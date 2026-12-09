import "server-only";

import { after } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPaymentSettings } from "@/features/payments/server/connection";
import { getProductsByIds } from "@/features/products/server/repo";
import { getOrder, ordersCol, timelineEvent } from "@/features/orders/server/repo";
import { fulfillmentBlocker } from "@/features/orders/constants";
import { fulfillOrder } from "@/features/orders/server/fulfill";
import type { Order } from "@/features/orders/types";
import { getFulfillmentModel, getFulfillmentSettings, readConnectionFor } from "@/features/fulfillment/server/settings";
import { supplierOrdersCol } from "@/features/fulfillment/server/switch";
import { cancelCjOrder, createCjOrder, findCjOrderByNumber, getCjOrder, payCjOrder } from "@/features/fulfillment/providers/cj";
import { cancelPrintfulOrder, createPrintfulOrder, getPrintfulOrder } from "@/features/fulfillment/providers/printful";
import {
  SupplierApiError,
  type SupplierOrderLine,
  type SupplierOrderSnapshot,
  type SupplierRecipient,
} from "@/features/fulfillment/providers/types";
import {
  FULFILLMENT_MODEL_INFO,
  isSupplierProvider,
  type SupplierOrder,
  type SupplierProvider,
} from "@/features/fulfillment/types";

// A send that died mid-request no longer blocks a retry after this long.
const SUBMIT_LOCK_MS = 3 * 60 * 1000;
// A lost CJ order is searched for from just before the create was attempted.
const LOOKUP_MARGIN_MS = 10 * 60 * 1000;
// After this, a failed send with no CJ order found is treated as never having reached CJ.
const LOOKUP_GIVE_UP_MS = 14 * 24 * 60 * 60 * 1000;

/** Network errors, timeouts and 5xx carry no CJ business code; only those can hide a created order. */
function isAmbiguous(err: unknown): boolean {
  if (!(err instanceof SupplierApiError)) return false;
  return err.code === null || err.status === null || (err.status ?? 0) >= 500;
}

export class SupplierOrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupplierOrderError";
  }
}

function supplierName(provider: SupplierProvider): string {
  return FULFILLMENT_MODEL_INFO[provider].supplier ?? "the supplier";
}

export function supplierOrderFromDoc(data: FirebaseFirestore.DocumentData | undefined): SupplierOrder | null {
  if (!data || !isSupplierProvider(data.provider) || typeof data.orderId !== "string") return null;
  return {
    orderId: data.orderId,
    provider: data.provider,
    status: data.status,
    externalOrderId: data.externalOrderId ?? null,
    externalRef: data.externalRef ?? null,
    test: data.test === true,
    cost: typeof data.cost === "number" ? data.cost : null,
    costCurrency: data.costCurrency ?? null,
    error: data.error ?? null,
    trackingCompany: data.trackingCompany ?? null,
    trackingNumber: data.trackingNumber ?? null,
    trackingUrl: data.trackingUrl ?? null,
    createAttemptedAt: typeof data.createAttemptedAt === "string" ? data.createAttemptedAt : null,
    storeFulfilled: data.storeFulfilled === true,
    cancelRequested: data.cancelRequested === true,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function getSupplierOrder(orderId: string): Promise<SupplierOrder | null> {
  return supplierOrderFromDoc((await supplierOrdersCol().doc(orderId).get()).data());
}

/**
 * The order's side effect: records a draft supplier order once the payment has cleared, and in
 * "send automatically" mode submits it after the response. Returns false when there's nothing to do.
 */
export async function recordSupplierOrder(order: Order): Promise<boolean> {
  const model = await getFulfillmentModel();
  if (!isSupplierProvider(model)) return false;
  const settings = await getFulfillmentSettings();
  // Orders placed before the supplier was connected belong to the previous model.
  if (settings.connectedAt && order.createdAt < settings.connectedAt) return false;
  // The order's own payment decides; older orders fall back to the connected Stripe key's mode.
  const livemode = order.livemode ?? (await getPaymentSettings()).livemode;
  const now = new Date().toISOString();
  const doc: SupplierOrder = {
    orderId: order.id,
    provider: model,
    status: "draft",
    externalOrderId: null,
    externalRef: null,
    test: !livemode,
    cost: null,
    costCurrency: null,
    error: null,
    trackingCompany: null,
    trackingNumber: null,
    trackingUrl: null,
    createAttemptedAt: null,
    storeFulfilled: false,
    cancelRequested: false,
    createdAt: now,
    updatedAt: now,
  };
  const created = await getAdminDb().runTransaction(async (tx) => {
    const ref = supplierOrdersCol().doc(order.id);
    if ((await tx.get(ref)).exists) return false;
    tx.set(ref, doc);
    return true;
  });
  if (!created) return true;
  const blocker = fulfillmentBlocker(order);
  await addTimeline(
    order.id,
    `Waiting to be sent to ${supplierName(model)}.${doc.test ? " (test mode)" : ""}${blocker ? ` ${blocker}` : ""}`,
  );
  if (settings.orderMode === "auto" && !blocker) {
    after(() =>
      submitSupplierOrder(order.id, "system").catch((err) => console.error("Automatic supplier send failed", err)),
    );
  }
  return true;
}

// The timeline is a record, not state: a failed write is logged and never undoes a supplier step.
async function addTimeline(orderId: string, message: string, actor: "system" | "staff" = "system"): Promise<void> {
  try {
    await ordersCol()
      .doc(orderId)
      .update({ timeline: FieldValue.arrayUnion(timelineEvent("supplier", message, actor)) });
  } catch (err) {
    console.error("Supplier timeline entry failed", err);
  }
}

function recipientFor(order: Order): SupplierRecipient {
  const a = order.shippingAddress;
  if (!a?.address1 || !a.city || !a.countryCode) {
    throw new SupplierOrderError("The order has no complete shipping address.");
  }
  return {
    name: [a.firstName, a.lastName].filter(Boolean).join(" ") || a.company || "Customer",
    address1: a.address1,
    address2: a.address2,
    city: a.city,
    provinceCode: a.provinceCode,
    province: a.province,
    countryCode: a.countryCode,
    country: a.country,
    zip: a.zip,
    phone: a.phone ?? order.phone,
    email: order.email,
  };
}

async function linesFor(order: Order, provider: SupplierProvider): Promise<SupplierOrderLine[]> {
  const products = new Map(
    (await getProductsByIds(order.lineItems.map((l) => l.productId).filter((id): id is string => !!id))).map((p) => [
      p.id,
      p,
    ]),
  );
  return order.lineItems.map((line) => {
    const variant = products.get(line.productId ?? "")?.variants.find((v) => v.id === line.variantId);
    if (!variant?.supplier || variant.supplier.provider !== provider) {
      throw new SupplierOrderError(`"${line.title}" isn't linked to a ${supplierName(provider)} product.`);
    }
    return { variantId: variant.supplier.variantId, quantity: line.quantity, unitPrice: line.price };
  });
}

/** `keepLock` leaves `submittingAt` alone, for writers (webhook, sync) that aren't the send holding it. */
async function saveSnapshot(
  orderId: string,
  snapshot: SupplierOrderSnapshot,
  extra: Record<string, unknown> = {},
  keepLock = false,
) {
  const lock = keepLock ? {} : { submittingAt: null };
  await supplierOrdersCol().doc(orderId).update({
    ...lock,
    status: snapshot.status,
    externalOrderId: snapshot.externalOrderId,
    externalRef: snapshot.externalRef,
    cost: snapshot.cost,
    costCurrency: snapshot.currency,
    error: snapshot.error,
    trackingCompany: snapshot.trackingCompany,
    trackingNumber: snapshot.trackingNumber,
    trackingUrl: snapshot.trackingUrl,
    updatedAt: new Date().toISOString(),
    ...extra,
  });
}

/** Sends (or, after a failure, re-sends) the order to the supplier. Safe to call twice: a lock and the supplier's own ids prevent duplicates. */
export async function submitSupplierOrder(orderId: string, actor: "system" | "staff"): Promise<SupplierOrder> {
  const ref = supplierOrdersCol().doc(orderId);
  const current = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const record = supplierOrderFromDoc(snap.data());
    if (!record) throw new SupplierOrderError("This order has no supplier order.");
    if (record.status !== "draft" && record.status !== "failed") {
      throw new SupplierOrderError("This order has already been sent.");
    }
    if (isLocked(snap.get("submittingAt"))) {
      throw new SupplierOrderError("This order is already being sent. Refresh in a moment.");
    }
    tx.update(ref, { submittingAt: new Date().toISOString() });
    return record;
  });

  let snapshot: SupplierOrderSnapshot;
  try {
    const order = await getOrder(orderId);
    if (!order) throw new SupplierOrderError("Order not found.");
    const blocker = fulfillmentBlocker(order);
    if (blocker) throw new SupplierOrderError(blocker);
    if (order.fulfillmentStatus === "fulfilled") throw new SupplierOrderError("This order has already been fulfilled.");
    snapshot = await sendToProvider(current, order);
  } catch (err) {
    const known = err instanceof SupplierApiError || err instanceof SupplierOrderError;
    if (!known) console.error("Supplier send failed", err);
    const message = known ? (err as Error).message : "Couldn't reach the supplier.";
    // Only the status changes: ids saved mid-send stay, so a retry pays the existing order instead of creating one.
    await ref.update({ status: "failed", error: message, submittingAt: null, updatedAt: new Date().toISOString() });
    await addTimeline(orderId, `Sending to ${supplierName(current.provider)} failed: ${message}`, actor);
    return (await getSupplierOrder(orderId))!;
  }

  try {
    await saveSnapshot(orderId, snapshot);
  } catch (err) {
    // The supplier has the order; leaving the lock in place stops an immediate resend.
    console.error("Saving the supplier order failed after the supplier accepted it", err);
  }
  await addTimeline(
    orderId,
    snapshot.status === "failed"
      ? `${supplierName(current.provider)} didn't accept the order: ${snapshot.error ?? "unknown error"}`
      : `Sent to ${supplierName(current.provider)}${snapshot.externalOrderId ? ` (order ${snapshot.externalOrderId})` : ""}.${
          current.test ? " Test mode: nothing was charged." : ""
        }`,
    actor,
  );
  // A recovered order may already have shipped: fulfil now rather than waiting for the daily sync.
  if (snapshot.status === "shipped") {
    await applySupplierUpdate(orderId, snapshot).catch((err) => console.error("Fulfilling a shipped supplier order failed", err));
  }
  return (await getSupplierOrder(orderId)) ?? current;
}

function isLocked(lockedAt: unknown): boolean {
  return typeof lockedAt === "string" && Date.now() - Date.parse(lockedAt) < SUBMIT_LOCK_MS;
}

function snapshotOf(record: SupplierOrder): SupplierOrderSnapshot {
  return {
    externalOrderId: record.externalOrderId,
    externalRef: record.externalRef,
    status: record.status,
    cost: record.cost,
    currency: record.costCurrency ?? "USD",
    error: null,
    trackingCompany: record.trackingCompany,
    trackingNumber: record.trackingNumber,
    trackingUrl: record.trackingUrl,
  };
}

async function sendToProvider(record: SupplierOrder, order: Order): Promise<SupplierOrderSnapshot> {
  if (record.provider === "cj") {
    const connection = await readConnectionFor("cj");
    if (!connection) throw new SupplierOrderError("CJ Dropshipping isn't connected.");
    // Created and paid as separate steps, with the ids saved in between, so a failure while paying
    // is retried by paying the same CJ order rather than creating a second one.
    const known = Boolean(record.externalRef || record.externalOrderId);
    let created: SupplierOrderSnapshot | null = known ? snapshotOf(record) : null;
    let paid = false;
    if (!created) {
      // Validation happens before anything reaches CJ, so these failures never trigger a lookup.
      const recipient = recipientFor(order);
      const lines = await linesFor(order, "cj");
      // A previous create may have reached CJ with its response lost; CJ would reject the same order
      // number again, so adopt that order. Only looked for when a create was actually attempted.
      const found = record.createAttemptedAt
        ? await findCjOrderByNumber(connection.credentials, order.id, Date.parse(record.createAttemptedAt) - LOOKUP_MARGIN_MS).catch(
            () => null,
          )
        : null;
      if (found) {
        created = found;
        paid = found.paid;
      } else {
        const attemptedAt = new Date().toISOString();
        await supplierOrdersCol().doc(order.id).update({ createAttemptedAt: record.createAttemptedAt ?? attemptedAt });
        try {
          created = await createCjOrder(connection.credentials, order.id, recipient, lines, record.test);
        } catch (err) {
          // Only an unclear failure (network, timeout, CJ 5xx) can hide a created order.
          if (!isAmbiguous(err)) throw err;
          const since = Date.parse(record.createAttemptedAt ?? attemptedAt) - LOOKUP_MARGIN_MS;
          const lost = await findCjOrderByNumber(connection.credentials, order.id, since).catch(() => null);
          if (!lost) throw err;
          created = lost;
          paid = lost.paid;
        }
      }
      await saveSnapshot(order.id, created, { submittingAt: new Date().toISOString() });
    }
    // Sandbox orders are never paid through the real wallet endpoint.
    if (record.test) return { ...created, status: "submitted", error: null };
    if (paid) return created;
    // A pay that timed out may still have gone through, so a retry checks CJ before paying again.
    if (known && created.externalOrderId) {
      const latest = await getCjOrder(connection.credentials, created.externalOrderId, created.externalRef, record.status);
      if (latest.paid) return latest;
    }
    await assertStillSendable(order.id);
    return payCjOrder(connection.credentials, created);
  }
  const connection = await readConnectionFor("printful");
  if (!connection) throw new SupplierOrderError("Printful isn't connected.");
  await assertStillSendable(order.id);
  try {
    // The external id makes a retry update the same Printful order instead of creating another.
    const snapshot = await createPrintfulOrder(
      connection.credentials,
      order.id,
      recipientFor(order),
      await linesFor(order, "printful"),
      !record.test,
    );
    // A test order stays an unconfirmed Printful draft; it counts as sent so it isn't offered again.
    return record.test && snapshot.status === "draft" ? { ...snapshot, status: "submitted" } : snapshot;
  } catch (err) {
    // An earlier attempt may have created (and charged) it before its response was lost.
    const existing = await getPrintfulOrder(connection.credentials, `@${order.id}`).catch(() => null);
    if (existing && (existing.status !== "draft" || record.test)) return existing;
    throw err;
  }
}

/** Re-checks the order right before money moves: a refund or cancel may have landed since the send began. */
async function assertStillSendable(orderId: string): Promise<void> {
  const [order, record] = await Promise.all([getOrder(orderId), getSupplierOrder(orderId)]);
  const blocker = order ? fulfillmentBlocker(order) : "Order not found.";
  if (blocker) throw new SupplierOrderError(blocker);
  if (record?.cancelRequested) throw new SupplierOrderError("The order was refunded while sending, so it wasn't placed.");
}

/** Re-reads the supplier's view of an order. A Printful order whose id was never saved is found by our order id. */
export async function refreshSupplierOrder(record: SupplierOrder): Promise<SupplierOrderSnapshot | null> {
  if (record.provider === "cj") {
    const connection = await readConnectionFor("cj");
    if (!connection) return null;
    if (record.externalOrderId) {
      return getCjOrder(connection.credentials, record.externalOrderId, record.externalRef, record.status);
    }
    // Only a failed send that actually attempted a create can have a CJ order we never heard back
    // about; after two weeks without one turning up, it's taken as never having reached CJ.
    const attempted = record.createAttemptedAt ? Date.parse(record.createAttemptedAt) : null;
    if (record.status !== "failed" || attempted === null || Date.now() - attempted > LOOKUP_GIVE_UP_MS) return null;
    const found = await findCjOrderByNumber(connection.credentials, record.orderId, attempted - LOOKUP_MARGIN_MS);
    if (!found || found.paid) return found;
    return {
      ...found,
      status: "failed",
      error: record.test ? "Found in CJ's sandbox." : "Found at CJ but not paid yet. Retry to pay it.",
    };
  }
  const connection = await readConnectionFor("printful");
  if (!connection) return null;
  return getPrintfulOrder(connection.credentials, record.externalOrderId ?? `@${record.orderId}`);
}

/** Cancels at the supplier when it can still be cancelled; an unsent draft is just closed. */
export async function cancelSupplierOrder(orderId: string, actor: "system" | "staff"): Promise<SupplierOrder> {
  const ref = supplierOrdersCol().doc(orderId);
  // Shares the send lock, so a cancel can't close an order that a send is about to place.
  const record = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const found = supplierOrderFromDoc(snap.data());
    if (!found) throw new SupplierOrderError("This order has no supplier order.");
    if (found.status === "cancelled") return found;
    if (found.status === "shipped") throw new SupplierOrderError("The supplier has already shipped this order.");
    if (isLocked(snap.get("submittingAt"))) {
      throw new SupplierOrderError("This order is being sent right now. Refresh in a moment, then cancel.");
    }
    tx.update(ref, { submittingAt: new Date().toISOString() });
    return found;
  });
  if (record.status === "cancelled") return record;

  try {
    if (record.externalOrderId) {
      if (record.provider === "cj") {
        const connection = await readConnectionFor("cj");
        if (!connection) throw new SupplierOrderError("CJ Dropshipping isn't connected.");
        if (!record.test && (record.status === "submitted" || record.status === "in_production")) {
          throw new SupplierOrderError("CJ has been paid for this order, so it can't be cancelled here. Contact CJ support.");
        }
        await cancelCjOrder(connection.credentials, snapshotOf(record));
      } else {
        const connection = await readConnectionFor("printful");
        if (!connection) throw new SupplierOrderError("Printful isn't connected.");
        const snapshot = await cancelPrintfulOrder(connection.credentials, record.externalOrderId);
        if (snapshot.status !== "cancelled") throw new SupplierOrderError("Printful couldn't cancel this order.");
      }
    }
  } catch (err) {
    await ref.update({ submittingAt: null });
    throw err;
  }
  await ref.update({ status: "cancelled", error: null, submittingAt: null, cancelRequested: false, updatedAt: new Date().toISOString() });
  await addTimeline(
    orderId,
    record.externalOrderId ? `Cancelled at ${supplierName(record.provider)}.` : "The supplier order was closed without sending.",
    actor,
  );
  return (await getSupplierOrder(orderId))!;
}

/** Finds the store order a supplier order belongs to, by the supplier's own id. */
export async function findOrderIdByExternalId(provider: SupplierProvider, externalOrderId: string): Promise<string | null> {
  const snap = await supplierOrdersCol()
    .where("provider", "==", provider)
    .where("externalOrderId", "==", externalOrderId)
    .limit(1)
    .get();
  return snap.empty ? null : snap.docs[0].id;
}

/**
 * Applies the supplier's current view of an order (always re-fetched from the supplier, never taken
 * from a webhook body). Once it has shipped with tracking, the store order is fulfilled and the
 * customer gets the usual shipping email. Never moves a shipped or cancelled order backwards.
 * `fulfilWithoutTracking` (the sync, a day after "shipped") stops a missing tracking number from
 * leaving the order unfulfilled for good.
 */
export async function applySupplierUpdate(
  orderId: string,
  snapshot: SupplierOrderSnapshot,
  options: { fulfilWithoutTracking?: boolean } = {},
): Promise<void> {
  const snap = await supplierOrdersCol().doc(orderId).get();
  const record = supplierOrderFromDoc(snap.data());
  if (!record) return;
  // A send or cancel in progress owns the record; the next webhook or sync picks up from its result.
  if (isLocked(snap.get("submittingAt"))) return;
  if (record.status === "shipped" && snapshot.status !== "shipped") return;
  if (record.status === "cancelled" && snapshot.status !== "shipped") return;
  // A test Printful order is a draft by design and was already marked sent.
  if (record.test && snapshot.status === "draft") return;
  const changed =
    record.status !== snapshot.status ||
    record.trackingNumber !== snapshot.trackingNumber ||
    (snapshot.error !== null && record.error !== snapshot.error);
  const needsFulfilment = snapshot.status === "shipped" && !record.storeFulfilled;
  if (!changed && !needsFulfilment) return;

  const name = supplierName(record.provider);
  if (changed) {
    await saveSnapshot(orderId, {
      ...snapshot,
      externalOrderId: snapshot.externalOrderId ?? record.externalOrderId,
      externalRef: snapshot.externalRef ?? record.externalRef,
      cost: snapshot.cost ?? record.cost,
      trackingCompany: snapshot.trackingCompany ?? record.trackingCompany,
      trackingNumber: snapshot.trackingNumber ?? record.trackingNumber,
      trackingUrl: snapshot.trackingUrl ?? record.trackingUrl,
    }, {}, true);
    if (snapshot.status === "failed" || snapshot.status === "cancelled") {
      await addTimeline(
        orderId,
        `${name} reports the order ${snapshot.status === "failed" ? "needs attention" : "was cancelled"}.${snapshot.error ? ` ${snapshot.error}` : ""}`,
      );
    } else if (snapshot.status !== record.status && snapshot.status !== "shipped") {
      await addTimeline(orderId, `${name} is ${snapshot.status === "in_production" ? "preparing" : "processing"} the order.`);
    }
  }

  const trackingNumber = snapshot.trackingNumber ?? record.trackingNumber;
  if (needsFulfilment && (trackingNumber || options.fulfilWithoutTracking)) {
    const result = await fulfillOrder(orderId, {
      trackingCompany: snapshot.trackingCompany ?? record.trackingCompany,
      trackingNumber,
      trackingUrl: snapshot.trackingUrl ?? record.trackingUrl,
      notifyCustomer: true,
      actor: "system",
      actorUid: null,
      alreadyShipped: true,
      shippedBy: name,
    });
    if (result.ok || result.error === "This order is already fulfilled.") {
      await supplierOrdersCol().doc(orderId).update({ storeFulfilled: true });
    } else {
      await addTimeline(orderId, `${name} shipped the order, but it couldn't be marked fulfilled: ${result.error}`);
    }
  }
}

/**
 * Called after a full refund. Never throws: a refund must not fail because the supplier can't cancel.
 * If a send is in flight the cancel is flagged instead: the send re-checks the flag before paying,
 * and the daily sync retries the cancel.
 */
export async function cancelSupplierOrderAfterRefund(orderId: string): Promise<void> {
  try {
    const record = await getSupplierOrder(orderId);
    if (!record || record.status === "cancelled" || record.status === "shipped") return;
    await supplierOrdersCol().doc(orderId).update({ cancelRequested: true });
    await cancelSupplierOrder(orderId, "system");
  } catch (err) {
    const known = err instanceof SupplierOrderError || err instanceof SupplierApiError;
    if (!known) console.error("Supplier cancel after refund failed", err);
    const message = known ? (err as Error).message : "the supplier couldn't be reached.";
    await addTimeline(orderId, `The order was refunded, but the supplier order isn't cancelled yet: ${message} It will be retried daily; cancel it with the supplier if it can't be.`);
  }
}
