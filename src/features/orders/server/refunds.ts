import "server-only";

import type Stripe from "stripe";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { emitEvent } from "@/lib/events/emit";
import { formatMoney, type MinorUnits } from "@/lib/money";
import {
  applyInventoryDeltasInTransaction,
  recordInventoryAdjustments,
} from "@/features/inventory/server/adjust";
import type { Order, OrderFinancialStatus, Refund } from "@/features/orders/types";
import {
  findOrderByPaymentIntent,
  getOrder,
  orderFromDoc,
  ordersCol,
  timelineEvent,
  type OrderStorage,
} from "@/features/orders/server/repo";
import { sendRefundNotification } from "@/features/orders/server/notify";
import { cancelSupplierOrderAfterRefund } from "@/features/fulfillment/server/orders";

export function refundedStatus(total: MinorUnits, refunded: MinorUnits): OrderFinancialStatus {
  return refunded >= total ? "refunded" : "partially_refunded";
}

/**
 * Records a refund on its order once, keyed by the Stripe or PayPal refund id, whether the
 * admin action or the gateway's webhook gets there first. Only the call that inserts it
 * emits the event and emails the customer.
 */
export async function recordRefund(
  orderId: string,
  refund: ({ stripeRefundId: string; paypalRefundId?: never } | { paypalRefundId: string; stripeRefundId?: never }) & {
    amount: MinorUnits;
    note: string | null;
  },
  actor: "staff" | "system",
): Promise<boolean> {
  const ref = ordersCol().doc(orderId);
  const isSame = (r: Refund) =>
    refund.stripeRefundId ? r.stripeRefundId === refund.stripeRefundId : r.paypalRefundId === refund.paypalRefundId;
  const order = await getAdminDb().runTransaction(async (tx) => {
    const current = orderFromDoc(await tx.get(ref));
    if (!current || current.refunds.some(isSame)) return null;
    const refunded = current.totals.refunded + refund.amount;
    const entry: Refund = {
      id: crypto.randomUUID(),
      amount: refund.amount,
      note: refund.note,
      lineItems: [],
      stripeRefundId: refund.stripeRefundId ?? null,
      ...(refund.paypalRefundId ? { paypalRefundId: refund.paypalRefundId } : {}),
      createdAt: new Date().toISOString(),
    };
    tx.update(ref, {
      refunds: FieldValue.arrayUnion(entry),
      "totals.refunded": refunded,
      financialStatus: refundedStatus(current.totals.total, refunded),
      updatedAt: entry.createdAt,
      timeline: FieldValue.arrayUnion(
        timelineEvent("refunded", `A refund of ${formatMoney(refund.amount, current.currencyCode)} was issued.`, actor),
      ),
    });
    return current;
  });
  if (!order) return false;
  // First, so a failing event or email can't stop it: a full refund means the goods shouldn't ship.
  if (order.totals.refunded + refund.amount >= order.totals.total) await cancelSupplierOrderAfterRefund(orderId);
  await emitEvent("order.refunded", {
    orderId,
    name: order.name,
    amount: refund.amount,
    currencyCode: order.currencyCode,
  });
  await sendRefundNotification(order, refund.amount);
  return true;
}

/** Puts every line item back in stock once per order. */
export async function restockOrder(orderId: string, actorUid: string | null): Promise<boolean> {
  const ref = ordersCol().doc(orderId);
  const applied = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const order = orderFromDoc(snap);
    if (!order || (snap.data() as Partial<OrderStorage>).inventoryRestocked) return null;
    const result = await applyInventoryDeltasInTransaction(
      tx,
      order.lineItems
        .filter((l) => l.productId && l.variantId)
        .map((l) => ({ productId: l.productId!, variantId: l.variantId!, delta: l.quantity })),
      "restock",
      orderId,
    );
    tx.update(ref, {
      inventoryRestocked: true,
      ...(order.fulfillmentStatus === "unfulfilled" ? { fulfillmentStatus: "restocked" } : {}),
      timeline: FieldValue.arrayUnion(timelineEvent("inventory", "Items were restocked.", actorUid ? "staff" : "system")),
    });
    return result;
  });
  if (!applied) return false;
  await recordInventoryAdjustments(applied.map((a) => ({ ...a, actorUid })));
  return true;
}

async function orderForPaymentIntent(stripe: Stripe, paymentIntent: string | Stripe.PaymentIntent | null): Promise<Order | null> {
  const id = typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id;
  if (!id) return null;
  const order = await findOrderByPaymentIntent(id);
  if (order) return order;
  const pi = typeof paymentIntent === "object" && paymentIntent ? paymentIntent : await stripe.paymentIntents.retrieve(id);
  const checkoutId = pi.metadata?.checkoutId;
  return checkoutId ? getOrder(checkoutId) : null;
}

/** charge.refunded: records every refund on the charge that the order doesn't have yet. */
export async function syncChargeRefunds(stripe: Stripe, charge: Stripe.Charge): Promise<void> {
  const order = await orderForPaymentIntent(stripe, charge.payment_intent);
  if (!order) return;
  const refunds = await stripe.refunds.list({ charge: charge.id, limit: 100 });
  for (const r of refunds.data) {
    if (r.status !== "succeeded" && r.status !== "pending") continue;
    await recordRefund(order.id, { stripeRefundId: r.id, amount: r.amount, note: r.reason ?? null }, "system");
  }
}

/** refund.failed: takes a recorded refund back off the order and notes it, once per refund. */
export async function reverseFailedRefund(stripe: Stripe, refund: Stripe.Refund): Promise<void> {
  if (refund.status !== "failed") return;
  const order = await orderForPaymentIntent(stripe, refund.payment_intent);
  if (!order) return;
  const ref = ordersCol().doc(order.id);
  const eventId = `refund-failed-${refund.id}`;
  await getAdminDb().runTransaction(async (tx) => {
    const current = orderFromDoc(await tx.get(ref));
    if (!current || current.timeline.some((e) => e.id === eventId)) return;
    const recorded = current.refunds.find((r) => r.stripeRefundId === refund.id);
    const refunded = Math.max(0, current.totals.refunded - (recorded?.amount ?? 0));
    const reason = refund.failure_reason ? ` (${refund.failure_reason.replace(/_/g, " ")})` : "";
    tx.update(ref, {
      ...(recorded
        ? {
            refunds: current.refunds.filter((r) => r !== recorded),
            "totals.refunded": refunded,
            financialStatus: refunded > 0 ? refundedStatus(current.totals.total, refunded) : "paid",
          }
        : {}),
      updatedAt: new Date().toISOString(),
      timeline: FieldValue.arrayUnion(
        timelineEvent(
          "refunded",
          `A refund of ${formatMoney(refund.amount, current.currencyCode)} failed${reason}. The customer wasn't refunded; check your Stripe dashboard.`,
          "system",
          eventId,
        ),
      ),
    });
  });
}

export const DISPUTED_TAG = "disputed";

/** charge.dispute.created: flags the order (tag + timeline) once per dispute. */
export async function flagDisputedOrder(stripe: Stripe, dispute: Stripe.Dispute): Promise<void> {
  const order = await orderForPaymentIntent(stripe, dispute.payment_intent);
  if (!order) return;
  await flagOrderDispute(order.id, {
    id: dispute.id,
    amount: dispute.amount,
    reason: dispute.reason,
    dashboard: "your Stripe dashboard",
  });
}

/** Tags the order as disputed and notes it on the timeline, once per dispute id. */
export async function flagOrderDispute(
  orderId: string,
  dispute: { id: string; amount: MinorUnits | null; reason: string; dashboard: string },
): Promise<void> {
  const ref = ordersCol().doc(orderId);
  const eventId = `dispute-${dispute.id}`;
  await getAdminDb().runTransaction(async (tx) => {
    const current = orderFromDoc(await tx.get(ref));
    if (!current || current.timeline.some((e) => e.id === eventId)) return;
    tx.update(ref, {
      tags: FieldValue.arrayUnion(DISPUTED_TAG),
      updatedAt: new Date().toISOString(),
      timeline: FieldValue.arrayUnion(
        timelineEvent(
          "disputed",
          `The customer opened a payment dispute${dispute.amount !== null ? ` for ${formatMoney(dispute.amount, current.currencyCode)}` : ""} (reason: ${dispute.reason.replace(/_/g, " ").toLowerCase()}). Respond in ${dispute.dashboard}.`,
          "system",
          eventId,
        ),
      ),
    });
  });
}
