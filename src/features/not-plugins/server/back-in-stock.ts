import "server-only";

import { createHash } from "node:crypto";
import { after } from "next/server";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getConfiguredAppUrl } from "@/features/payments/server/stripe-client";
import { normalizeEmail } from "@/features/customers/server/repo";
import { isHardSuppressed } from "@/features/marketing/server/suppressions";
import {
  isEmailConfigured,
  sendNotification,
} from "@/features/notifications/server/send";
import { productFromDoc, productsCol } from "@/features/products/server/repo";
import { isVariantAvailable } from "@/features/products/variants";
import type { Product, ProductVariant } from "@/features/products/types";
import { getBackInStockSettings } from "@/features/not-plugins/server/settings";

export const BACK_IN_STOCK_PATH = "/api/back-in-stock/send";
const MAX_ATTEMPTS = 3;
const STALE_SENDING_MS = 10 * 60 * 1000;
// Resend allows 2 requests a second.
const SEND_GAP_MS = 550;
const PER_PRODUCT_LIMIT = 1000;

type RequestStatus = "waiting" | "sending" | "sent" | "failed" | "skipped";

/** One per email + variant (Admin SDK only); asking again after an alert re-arms it. */
function requestsCol() {
  return getAdminDb().collection("backInStockRequests");
}

/** Products someone is waiting for, so a run only looks at those instead of scanning every request. */
function watchedCol() {
  return getAdminDb().collection("backInStockProducts");
}

function requestId(
  email: string,
  productId: string,
  variantId: string
): string {
  return createHash("sha256")
    .update(`${email}|${productId}|${variantId}`)
    .digest("hex")
    .slice(0, 40);
}

export class BackInStockInputError extends Error {}

async function loadProduct(productId: string): Promise<Product | null> {
  if (!/^[\w-]{1,128}$/.test(productId)) return null;
  return productFromDoc(await productsCol().doc(productId).get());
}

export async function requestBackInStock(input: {
  email: string;
  productId: string;
  variantId: string;
}): Promise<void> {
  if (!(await getBackInStockSettings()).enabled)
    throw new BackInStockInputError("Stock alerts aren't available.");
  const product = await loadProduct(input.productId);
  const variant =
    product?.status === "active"
      ? product.variants.find((v) => v.id === input.variantId)
      : undefined;
  if (!product || !variant)
    throw new BackInStockInputError("This product isn't available.");
  if (isVariantAvailable(variant))
    throw new BackInStockInputError("Good news: it's in stock now.");
  const email = normalizeEmail(input.email);
  const ref = requestsCol().doc(requestId(email, product.id, variant.id));
  await getAdminDb().runTransaction(async (tx) => {
    const status = (await tx.get(ref)).get("status") as
      | RequestStatus
      | undefined;
    const now = new Date();
    if (status !== "waiting" && status !== "sending") {
      tx.set(ref, {
        email,
        productId: product.id,
        variantId: variant.id,
        status: "waiting" satisfies RequestStatus,
        attempts: 0,
        requestedAtMs: now.getTime(),
        createdAt: now.toISOString(),
      });
    }
    tx.set(
      watchedCol().doc(product.id),
      { title: product.title, updatedAt: now.toISOString() },
      { merge: true }
    );
  });
}

export interface BackInStockRun {
  sent: number;
  skipped: number;
  failed: number;
  /** Ran out of time with alerts still to send. */
  more: boolean;
}

class SkipAlert extends Error {}

async function sendOne(
  ref: FirebaseFirestore.DocumentReference,
  product: Product,
  variant: ProductVariant,
  appUrl: string
): Promise<"sent" | "skipped" | "failed" | "busy"> {
  const claim = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const status = snap.get("status") as RequestStatus | undefined;
    const stale =
      status === "sending" &&
      Date.now() - (Number(snap.get("claimedAt")) || 0) > STALE_SENDING_MS;
    if (status !== "waiting" && !stale) return null;
    const attempts = (Number(snap.get("attempts")) || 0) + 1;
    tx.update(ref, { status: "sending", claimedAt: Date.now(), attempts });
    return {
      email: String(snap.get("email")),
      requestedAtMs: Number(snap.get("requestedAtMs")) || 0,
      attempts,
    };
  });
  if (!claim) return "busy";
  try {
    if (await isHardSuppressed(claim.email))
      throw new SkipAlert("Address is suppressed.");
    const result = await sendNotification({
      id: "back_in_stock",
      to: claim.email,
      vars: {
        "product.title": product.title,
        "variant.title": variant.optionValues.length ? variant.title : "",
        "product.url": `${appUrl}/products/${product.handle}`,
      },
      // Not Plugins → Back in stock is the on/off switch, not the notification toggle.
      force: true,
      idempotencyKey: `back-in-stock-${ref.id}-${claim.requestedAtMs}`,
    });
    if (!result.sent) throw new Error(result.reason);
    // If this write fails the claim goes stale and a later run retries under the same idempotency key.
    await ref
      .update({ status: "sent", sentAt: new Date().toISOString() })
      .catch((err) =>
        console.error("[back-in-stock] couldn't record a sent alert", err)
      );
    return "sent";
  } catch (err) {
    const record = (patch: Record<string, unknown>) =>
      ref
        .update(patch)
        .catch((e) =>
          console.error("[back-in-stock] couldn't record an alert outcome", e)
        );
    if (err instanceof SkipAlert) {
      await record({ status: "skipped", reason: err.message });
      return "skipped";
    }
    const message = err instanceof Error ? err.message : "Send failed";
    // Another run (restock, hourly job, the button) may be sending at the same time.
    const rateLimited = /rate limit|too many requests/i.test(message);
    const attempts = rateLimited ? claim.attempts - 1 : claim.attempts;
    const failed = attempts >= MAX_ATTEMPTS;
    await record({
      status: failed ? "failed" : "waiting",
      attempts,
      lastError: message.slice(0, 300),
    });
    return "failed";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Emails everyone waiting for a variant of this product that is in stock again. */
async function sendForProduct(
  productId: string,
  appUrl: string,
  deadline: number,
  run: BackInStockRun
): Promise<void> {
  const watchedSnap = await watchedCol().doc(productId).get();
  // Skipped if a new request touched it meanwhile, so that request is still found by later runs.
  const unwatch = () =>
    watchedSnap.exists
      ? watchedSnap.ref
          .delete({ lastUpdateTime: watchedSnap.updateTime })
          .catch(() => {})
      : Promise.resolve();
  const product = await loadProduct(productId);
  if (
    product &&
    (product.status !== "active" || !product.variants.some(isVariantAvailable))
  )
    return;
  const snap = await requestsCol()
    .where("productId", "==", productId)
    .where("status", "in", ["waiting", "sending"] satisfies RequestStatus[])
    .limit(PER_PRODUCT_LIMIT)
    .get();
  const open = snap.docs;
  if (!product) {
    await Promise.all(
      open.map((d) =>
        d.ref.update({ status: "skipped", reason: "The product was deleted." })
      )
    );
    run.skipped += open.length;
    await unwatch();
    return;
  }
  if (open.length === 0) {
    await unwatch();
    return;
  }
  const variants = new Map(product.variants.map((v) => [v.id, v]));
  for (const doc of open) {
    const variant = variants.get(doc.get("variantId"));
    if (!variant) {
      await doc.ref.update({
        status: "skipped",
        reason: "The variant was removed.",
      });
      run.skipped += 1;
      continue;
    }
    if (!isVariantAvailable(variant)) continue;
    if (Date.now() > deadline) {
      run.more = true;
      return;
    }
    const outcome = await sendOne(doc.ref, product, variant, appUrl);
    if (outcome !== "busy") {
      run[outcome] += 1;
      await sleep(SEND_GAP_MS);
    }
  }
}

/**
 * Sends alerts for restocked variants: the hourly QStash job and "Send alerts now" check every
 * watched product, a restock (`queueBackInStockAlerts`) only the products it touched.
 */
export async function sendBackInStockAlerts(
  deadline: number,
  productIds?: string[]
): Promise<BackInStockRun> {
  const run: BackInStockRun = { sent: 0, skipped: 0, failed: 0, more: false };
  if (!isAdminConfigured() || !isEmailConfigured()) return run;
  if (!(await getBackInStockSettings()).enabled) return run;
  const appUrl = getConfiguredAppUrl();
  if (!appUrl)
    throw new Error("Back-in-stock emails need NEXT_PUBLIC_APP_URL.");
  const watched = productIds
    ? (
        await getAdminDb().getAll(
          ...productIds.map((id) => watchedCol().doc(id))
        )
      )
        .filter((d) => d.exists)
        .map((d) => d.id)
    : (await watchedCol().select().get()).docs.map((d) => d.id);
  for (const productId of watched) {
    if (Date.now() > deadline) {
      run.more = true;
      break;
    }
    await sendForProduct(productId, appUrl, deadline, run);
  }
  return run;
}

/** Called after stock goes up: sends alerts once the response is done. The hourly job catches anything missed. */
export function queueBackInStockAlerts(productIds: string[]): void {
  const ids = [...new Set(productIds)].filter((id) =>
    /^[\w-]{1,128}$/.test(id)
  );
  if (ids.length === 0 || !isAdminConfigured()) return;
  try {
    after(() =>
      sendBackInStockAlerts(Date.now() + 60_000, ids).catch((err) =>
        console.error(
          "[back-in-stock] couldn't send alerts after a restock",
          err
        )
      )
    );
  } catch {
    // Outside a request (scripts): the hourly job sends them.
  }
}

export interface BackInStockOverview {
  waiting: number;
  sent: number;
  /** Most-wanted products right now. */
  top: { productId: string; title: string; waiting: number }[];
}

export async function backInStockOverview(): Promise<BackInStockOverview> {
  if (!isAdminConfigured()) return { waiting: 0, sent: 0, top: [] };
  const [waiting, sent, sample, watched] = await Promise.all([
    requestsCol().where("status", "==", "waiting").count().get(),
    requestsCol().where("status", "==", "sent").count().get(),
    requestsCol()
      .where("status", "==", "waiting")
      .select("productId")
      .limit(2000)
      .get(),
    watchedCol().select("title").get(),
  ]);
  const titles = new Map(
    watched.docs.map((d) => [d.id, String(d.get("title") ?? "")])
  );
  const counts = new Map<string, number>();
  for (const d of sample.docs) {
    const id = String(d.get("productId"));
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return {
    waiting: waiting.data().count,
    sent: sent.data().count,
    top: [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([productId, n]) => ({
        productId,
        title: titles.get(productId) || "Deleted product",
        waiting: n,
      })),
  };
}
