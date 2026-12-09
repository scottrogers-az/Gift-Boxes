import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { emailLinkUrl, signEmailLink } from "@/lib/signed-link";
import { getConfiguredAppUrl } from "@/features/payments/server/stripe-client";
import { getCustomerByEmail } from "@/features/customers/server/repo";
import { isHardSuppressed } from "@/features/marketing/server/suppressions";
import {
  isEmailConfigured,
  sendNotification,
} from "@/features/notifications/server/send";
import { getOrder } from "@/features/orders/server/repo";
import type { Order } from "@/features/orders/types";
import { getReviewRequestSettings } from "@/features/not-plugins/server/settings";

export const REVIEW_REQUESTS_PATH = "/api/reviews/requests";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const STALE_SENDING_MS = 10 * 60 * 1000;

type RequestStatus = "scheduled" | "sending" | "sent" | "skipped" | "failed";

function requestsCol() {
  return getAdminDb().collection("reviewRequests");
}

/** The review page link for an order: the signature covers the order id. */
export function reviewPageUrl(appUrl: string, orderId: string): string | null {
  const s = signEmailLink("review", orderId);
  return s
    ? `${appUrl}/reviews/write?o=${encodeURIComponent(orderId)}&s=${s}`
    : null;
}

/**
 * Called when an order is fulfilled: schedules one review request, sent `delayDays` later by the
 * hourly job (QStash) or "Send due requests now". Once per order; never throws.
 */
export async function scheduleReviewRequest(order: Order): Promise<void> {
  try {
    if (!isAdminConfigured() || !order.email) return;
    const settings = await getReviewRequestSettings();
    if (!settings.enabled) return;
    const now = Date.now();
    await requestsCol()
      .doc(order.id)
      .create({
        status: "scheduled" satisfies RequestStatus,
        email: order.email,
        orderName: order.name,
        dueAt: new Date(now + settings.delayDays * DAY_MS).toISOString(),
        attempts: 0,
        createdAt: new Date(now).toISOString(),
      });
  } catch (err) {
    // ALREADY_EXISTS (code 6): the order was fulfilled before.
    if ((err as { code?: number }).code !== 6)
      console.error("[reviews] couldn't schedule a review request", err);
  }
}

class SkipRequest extends Error {}
/** A problem with the store's setup (feature off, missing secret): left scheduled for a later run. */
class DeferRequest extends Error {}

type SendOutcome = "sent" | "skipped" | "failed" | "deferred" | "busy";

/**
 * Sends one due request after re-checking the order, the settings and the person's consent.
 * Finished requests drop `dueAt`, so the due query only ever sees ones still waiting.
 */
async function sendOne(orderId: string, appUrl: string): Promise<SendOutcome> {
  const ref = requestsCol().doc(orderId);
  const claim = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const status = snap.get("status") as RequestStatus | undefined;
    const stale =
      status === "sending" &&
      Date.now() - (Number(snap.get("claimedAt")) || 0) > STALE_SENDING_MS;
    if (status !== "scheduled" && !stale) return null;
    const attempts = (Number(snap.get("attempts")) || 0) + 1;
    tx.update(ref, { status: "sending", claimedAt: Date.now(), attempts });
    return { email: String(snap.get("email")), attempts };
  });
  if (!claim) return "busy";

  try {
    const settings = await getReviewRequestSettings();
    if (!settings.enabled)
      throw new DeferRequest("Review requests are turned off.");
    const order = await getOrder(orderId);
    if (!order) throw new SkipRequest("The order no longer exists.");
    if (
      order.cancelledAt ||
      order.financialStatus === "refunded" ||
      order.financialStatus === "voided"
    ) {
      throw new SkipRequest("The order was cancelled or refunded.");
    }
    if (!order.lineItems.some((l) => l.productId))
      throw new SkipRequest("Nothing in the order can be reviewed.");
    const customer = await getCustomerByEmail(claim.email);
    const consent = customer?.emailMarketingConsent.state ?? "not_subscribed";
    if (consent === "unsubscribed")
      throw new SkipRequest("Unsubscribed from emails.");
    if (settings.onlySubscribers && consent !== "subscribed")
      throw new SkipRequest("Not subscribed to marketing.");
    if (await isHardSuppressed(claim.email))
      throw new SkipRequest("Address is suppressed.");

    const reviewUrl = reviewPageUrl(appUrl, orderId);
    const unsubscribeUrl = emailLinkUrl(
      appUrl,
      "/unsubscribe",
      "unsubscribe",
      claim.email
    );
    const oneClick = signEmailLink("unsubscribe", claim.email);
    if (!reviewUrl || !unsubscribeUrl || !oneClick)
      throw new DeferRequest("Review links need COOKIE_SECRET_CURRENT.");
    const address = order.shippingAddress ?? order.billingAddress;
    const result = await sendNotification({
      id: "review_request",
      to: claim.email,
      vars: {
        "customer.first_name":
          address?.firstName || customer?.firstName || "there",
        "order.name": order.name,
        "review.url": reviewUrl,
        "unsubscribe.url": unsubscribeUrl,
      },
      // Not Plugins → Review requests is the on/off switch, not the notification toggle.
      force: true,
      headers: {
        "List-Unsubscribe": `<${appUrl}/api/email/unsubscribe?e=${encodeURIComponent(claim.email.toLowerCase())}&s=${oneClick}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      idempotencyKey: `review-request-${orderId}`,
    });
    if (!result.sent) throw new Error(result.reason);
    // If this write fails the claim goes stale and the next hourly run retries inside Resend's
    // 24-hour idempotency window, so the customer isn't emailed twice.
    await ref
      .update({
        status: "sent",
        sentAt: new Date().toISOString(),
        dueAt: FieldValue.delete(),
      })
      .catch((err) =>
        console.error("[reviews] couldn't record a sent review request", err)
      );
    return "sent";
  } catch (err) {
    if (err instanceof SkipRequest) {
      await ref.update({
        status: "skipped",
        reason: err.message,
        dueAt: FieldValue.delete(),
      });
      return "skipped";
    }
    if (err instanceof DeferRequest) {
      await ref.update({
        status: "scheduled",
        attempts: claim.attempts - 1,
        lastError: err.message,
      });
      return "deferred";
    }
    const lastError =
      err instanceof Error ? err.message.slice(0, 300) : "Send failed";
    // Retried on the next run (same idempotency key), up to MAX_ATTEMPTS.
    const failed = claim.attempts >= MAX_ATTEMPTS;
    await ref.update({
      status: failed ? "failed" : "scheduled",
      lastError,
      ...(failed ? { dueAt: FieldValue.delete() } : {}),
    });
    return "failed";
  }
}

export interface ReviewRequestRun {
  sent: number;
  skipped: number;
  failed: number;
  /** Left scheduled because of a setup problem (feature off, missing secret). */
  deferred: number;
  /** More were due than this run had time for. */
  more: boolean;
}

const BATCH = 200;

function dueQuery() {
  return requestsCol().where("dueAt", "<=", new Date().toISOString());
}

/** Sends the requests that are due, oldest first (the hourly QStash job and "Send due requests now"). */
export async function sendDueReviewRequests(
  deadline: number
): Promise<ReviewRequestRun> {
  const run: ReviewRequestRun = {
    sent: 0,
    skipped: 0,
    failed: 0,
    deferred: 0,
    more: false,
  };
  if (!isAdminConfigured() || !isEmailConfigured()) return run;
  const appUrl = getConfiguredAppUrl();
  if (!appUrl)
    throw new Error("Review request links need NEXT_PUBLIC_APP_URL.");
  const due = await dueQuery().orderBy("dueAt").limit(BATCH).select().get();
  for (const doc of due.docs) {
    if (Date.now() > deadline) {
      run.more = true;
      break;
    }
    const outcome = await sendOne(doc.id, appUrl);
    if (outcome === "deferred") {
      // The same setup problem applies to every other request; stop here.
      run.deferred += 1;
      break;
    }
    if (outcome !== "busy") run[outcome] += 1;
  }
  if (due.size === BATCH) run.more = true;
  return run;
}

export async function reviewRequestCounts(): Promise<{
  scheduled: number;
  sent: number;
  due: number;
}> {
  if (!isAdminConfigured()) return { scheduled: 0, sent: 0, due: 0 };
  const [scheduled, sent, due] = await Promise.all([
    requestsCol().where("status", "==", "scheduled").count().get(),
    requestsCol().where("status", "==", "sent").count().get(),
    dueQuery().count().get(),
  ]);
  return {
    scheduled: scheduled.data().count,
    sent: sent.data().count,
    due: due.data().count,
  };
}
