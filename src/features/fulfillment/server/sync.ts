import "server-only";

import { revalidateTag } from "next/cache";
import { FieldPath, type Query } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { listAllProducts, productFromDoc, productsCol } from "@/features/products/server/repo";
import { PRODUCTS_TAG } from "@/features/products/server/storefront";
import { recordInventoryAdjustments, type AdjustmentRecord } from "@/features/inventory/server/adjust";
import { getOrder } from "@/features/orders/server/repo";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import { getFulfillmentModel, readConnectionFor } from "@/features/fulfillment/server/settings";
import { supplierOrdersCol } from "@/features/fulfillment/server/switch";
import { fetchSupplierProduct } from "@/features/fulfillment/server/import";
import {
  applySupplierUpdate,
  cancelSupplierOrder,
  refreshSupplierOrder,
  supplierOrderFromDoc,
} from "@/features/fulfillment/server/orders";
import { registerCjWebhook } from "@/features/fulfillment/providers/cj";
import { SupplierApiError, type SupplierProductDetail } from "@/features/fulfillment/providers/types";
import { isSupplierProvider, type SupplierOrder, type SupplierProvider } from "@/features/fulfillment/types";
import type { ProductVariant } from "@/features/products/types";

export interface SyncSummary {
  model: string;
  ordersChecked: number;
  productsSynced: number;
  errors: number;
  stoppedEarly: boolean;
}

/** Every doc a query matches, in pages, until `deadline`. */
async function* paged(query: Query, deadline: number) {
  let last: string | null = null;
  while (Date.now() < deadline) {
    let page = query.orderBy(FieldPath.documentId()).limit(100);
    if (last) page = page.startAfter(last);
    const snap = await page.get();
    for (const doc of snap.docs) yield doc;
    if (snap.size < 100) return;
    last = snap.docs[snap.docs.length - 1].id;
  }
}

/**
 * The daily safety net: re-enables CJ's webhook (CJ switches it off after failed deliveries),
 * retries cancels a refund couldn't finish, re-reads open supplier orders (CJ never re-sends a
 * missed webhook), then refreshes supplier stock, availability and cost, oldest-synced products
 * first. Stops at `deadline`; the route queues a products-only continuation (`productsOnly`) that
 * skips the webhook and order passes, and anything left carries on the next day.
 */
export async function runSupplierSync(deadline: number, options: { productsOnly?: boolean } = {}): Promise<SyncSummary> {
  const model = await getFulfillmentModel();
  const summary: SyncSummary = { model, ordersChecked: 0, productsSynced: 0, errors: 0, stoppedEarly: false };
  if (!isSupplierProvider(model)) return summary;
  const fail = (what: string, id: string, err: unknown) => {
    summary.errors++;
    console.error(`[suppliers] ${what} failed`, id, err);
  };

  if (!options.productsOnly) {
    if (model === "cj") {
      const connection = await readConnectionFor("cj");
      const appUrl = await getAppUrl();
      if (connection && !/\/\/(localhost|127\.0\.0\.1)/.test(appUrl)) {
        await registerCjWebhook(connection.credentials, `${appUrl}/api/webhooks/suppliers/cj/${connection.webhookSecret}`).catch(
          (err) => fail("webhook re-register", "cj", err),
        );
      }
    }

    const orders = supplierOrdersCol().where("provider", "==", model);
    for await (const doc of paged(orders.where("cancelRequested", "==", true), deadline)) {
      await cancelSupplierOrder(doc.id, "system").catch((err) => fail("pending cancel", doc.id, err));
    }

    const check = async (record: SupplierOrder) => {
      try {
        const snapshot = await refreshSupplierOrder(record);
        // Seen as shipped on an earlier day and still without tracking: fulfil without it.
        if (snapshot) await applySupplierUpdate(record.orderId, snapshot, { fulfilWithoutTracking: record.status === "shipped" });
        summary.ordersChecked++;
      } catch (err) {
        fail("order sync", record.orderId, err);
      }
    };
    for await (const doc of paged(orders.where("status", "in", ["submitted", "in_production", "failed"]), deadline)) {
      const record = supplierOrderFromDoc(doc.data());
      if (record && !(record.status === "failed" && record.test)) await check(record);
    }
    for await (const doc of paged(orders.where("status", "==", "shipped").where("storeFulfilled", "==", false), deadline)) {
      const record = supplierOrderFromDoc(doc.data());
      if (record) await check(record);
    }
  }
  if (Date.now() > deadline) return { ...summary, stoppedEarly: true };

  const pending = await unsentQuantities(model, deadline);
  const products = (await listAllProducts())
    .map((p) => ({ product: p, links: p.variants.filter((v) => v.supplier?.provider === model) }))
    .filter((p) => p.links.length > 0)
    .sort((a, b) => oldestSync(a.links).localeCompare(oldestSync(b.links)));
  let changed = false;
  for (const { product, links } of products) {
    if (Date.now() > deadline) {
      summary.stoppedEarly = true;
      break;
    }
    try {
      let detail: SupplierProductDetail;
      try {
        detail = await fetchSupplierProduct(model, links[0].supplier!.productId);
      } catch (err) {
        // Gone at the supplier: every linked variant becomes unavailable instead of selling on.
        if (!(err instanceof SupplierApiError && err.status === 404)) throw err;
        detail = { id: links[0].supplier!.productId, title: product.title, descriptionHtml: "", images: [], options: [], variants: [], currency: "USD" };
      }
      changed = (await applyProductSync(product.id, model, detail, pending)) || changed;
      summary.productsSynced++;
    } catch (err) {
      fail("product sync", product.id, err);
    }
  }
  if (changed) revalidateTag(PRODUCTS_TAG);
  return summary;
}

/**
 * Units sold here but not yet placed with CJ (paid orders still waiting to be sent). CJ's stock
 * figure doesn't include them, so they're taken off it to avoid selling the same units twice.
 */
async function unsentQuantities(model: SupplierProvider, deadline: number): Promise<Map<string, number>> {
  const pending = new Map<string, number>();
  if (model !== "cj") return pending;
  const query = supplierOrdersCol().where("provider", "==", model).where("status", "in", ["draft", "failed"]);
  for await (const doc of paged(query, deadline)) {
    if (doc.get("externalOrderId")) continue;
    const order = await getOrder(doc.id);
    for (const line of order?.lineItems ?? []) {
      if (!line.productId || !line.variantId) continue;
      const key = `${line.productId}:${line.variantId}`;
      pending.set(key, (pending.get(key) ?? 0) + line.quantity);
    }
  }
  return pending;
}

function oldestSync(variants: ProductVariant[]): string {
  return variants.map((v) => v.supplier?.syncedAt ?? "").sort()[0] ?? "";
}

/** A variant's supplier state: CJ stock is mirrored; Printful makes to order unless unavailable. */
function syncedVariant(
  v: ProductVariant,
  provider: SupplierProvider,
  detail: SupplierProductDetail,
  now: string,
  unsent: number,
): ProductVariant {
  if (!v.supplier || v.supplier.provider !== provider) return v;
  const source = detail.variants.find((d) => d.id === v.supplier!.variantId);
  const supplier = { ...v.supplier, cost: source?.cost ?? v.supplier.cost, syncedAt: now };
  if (!source || !source.available) return { ...v, supplier, tracked: true, inventoryPolicy: "deny", inventoryQuantity: 0 };
  if (provider === "cj") return { ...v, supplier, tracked: true, inventoryQuantity: Math.max(0, (source.stock ?? 0) - unsent) };
  return { ...v, supplier, tracked: false };
}

async function applyProductSync(
  productId: string,
  provider: SupplierProvider,
  detail: SupplierProductDetail,
  pending: Map<string, number>,
): Promise<boolean> {
  const ref = productsCol().doc(productId);
  const now = new Date().toISOString();
  const adjustments = await getAdminDb().runTransaction(async (tx) => {
    const product = productFromDoc(await tx.get(ref));
    if (!product) return null;
    const variants = product.variants.map((v) => syncedVariant(v, provider, detail, now, pending.get(`${productId}:${v.id}`) ?? 0));
    const changes: AdjustmentRecord[] = [];
    product.variants.forEach((before, i) => {
      const after = variants[i];
      if (after.tracked && before.inventoryQuantity !== after.inventoryQuantity) {
        changes.push({
          productId,
          variantId: after.id,
          delta: after.inventoryQuantity - before.inventoryQuantity,
          available: after.inventoryQuantity,
          reason: "correction",
          actorUid: null,
        });
      }
    });
    const visible = product.variants.some(
      (v, i) => v.inventoryQuantity !== variants[i].inventoryQuantity || v.tracked !== variants[i].tracked,
    );
    tx.update(ref, { variants, ...(visible ? { updatedAt: now } : {}) });
    return { changes, visible };
  });
  if (!adjustments) return false;
  await recordInventoryAdjustments(adjustments.changes);
  return adjustments.visible;
}
