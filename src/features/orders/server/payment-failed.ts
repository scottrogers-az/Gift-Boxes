import "server-only";

import type Stripe from "stripe";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { emitEvent } from "@/lib/events/emit";
import { reverseCustomerOrderInTransaction } from "@/features/customers/server/repo";
import { reverseDiscountUsageInTransaction } from "@/features/discounts/server/repo";
import { processCheckoutSession } from "@/features/orders/server/checkout-completed";
import { restockOrder } from "@/features/orders/server/refunds";
import { orderFromDoc, ordersCol, timelineEvent, type OrderStorage } from "@/features/orders/server/repo";
import type { Order } from "@/features/orders/types";

type Reversal = keyof NonNullable<OrderStorage["paymentFailureReversals"]>;

async function claimReversal(orderId: string, key: Reversal): Promise<boolean> {
  const ref = ordersCol().doc(orderId);
  return getAdminDb().runTransaction(async (tx) => {
    const pending = ((await tx.get(ref)).data() as Partial<OrderStorage> | undefined)?.paymentFailureReversals;
    if (!pending?.[key]) return false;
    tx.update(ref, { [`paymentFailureReversals.${key}`]: false });
    return true;
  });
}

/** Undoes stock, customer and discount updates for a voided order; resumable after a crash. */
async function runPaymentFailureReversals(orderId: string): Promise<void> {
  const db = getAdminDb();
  const ref = ordersCol().doc(orderId);
  const snap = await ref.get();
  const order = orderFromDoc(snap);
  const storage = snap.data() as Partial<OrderStorage> | undefined;
  const pending = storage?.paymentFailureReversals;
  if (!order || !pending) return;

  if (pending.inventory) {
    await restockOrder(orderId, null);
    await claimReversal(orderId, "inventory");
  }

  if (pending.customer && order.customerId) {
    const customerId = order.customerId;
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data() as Partial<OrderStorage> | undefined;
      if (!current?.paymentFailureReversals?.customer) return;
      await reverseCustomerOrderInTransaction(tx, customerId, order.totals.total);
      tx.update(ref, { "paymentFailureReversals.customer": false });
    });
  }

  const discountId = storage?.discountIds?.[0];
  if (pending.discount && discountId) {
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data() as Partial<OrderStorage> | undefined;
      if (!current?.paymentFailureReversals?.discount) return;
      await reverseDiscountUsageInTransaction(tx, discountId, order.email, orderId);
      tx.update(ref, { "paymentFailureReversals.discount": false });
    });
  }
}

/**
 * checkout.session.async_payment_failed: a delayed payment (e.g. bank debit) was declined.
 * The pending order is voided and cancelled, and the stock, customer spend and discount use
 * recorded when it was placed are reversed exactly once.
 */
export async function voidFailedCheckoutSession(stripe: Stripe, sessionId: string): Promise<void> {
  const order = await processCheckoutSession(stripe, sessionId);
  if (order) await voidPendingOrder(order);
}

/** Voids and cancels a pending order whose payment failed, reversing what it already did, once. */
export async function voidPendingOrder(order: Order): Promise<void> {
  const ref = ordersCol().doc(order.id);
  const voided = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = orderFromDoc(snap);
    if (!current || current.financialStatus !== "pending") return false;
    const fx = (snap.data() as Partial<OrderStorage>).sideEffects;
    const now = new Date().toISOString();
    tx.update(ref, {
      financialStatus: "voided",
      cancelledAt: now,
      cancelReason: "declined",
      updatedAt: now,
      // Side effects that never ran must not run later; ones that ran get reversed.
      sideEffects: { inventory: true, customer: true, discount: true, confirmation: true, paid: true, supplier: true },
      paymentFailureReversals: {
        inventory: fx?.inventory === true,
        customer: fx?.customer === true,
        discount: fx?.discount === true,
      },
      timeline: FieldValue.arrayUnion(
        timelineEvent("cancelled", "The payment failed, so the order was voided and cancelled."),
      ),
    });
    return true;
  });
  await runPaymentFailureReversals(order.id);
  if (voided) await emitEvent("order.cancelled", { orderId: order.id, name: order.name, reason: "payment_failed" });
}
