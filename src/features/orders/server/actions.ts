"use server";

import type Stripe from "stripe";
import { FieldValue } from "firebase-admin/firestore";
import { formatMoney } from "@/lib/money";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreStripe } from "@/features/payments/server/stripe-client";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { orderFromDoc, ordersCol, timelineEvent } from "@/features/orders/server/repo";
import { recordRefund, restockOrder } from "@/features/orders/server/refunds";
import type { Order } from "@/features/orders/types";
import { readPaypalCredentials } from "@/features/paypal/server/connection";
import { PaypalApiError, fromPaypalValue, refundCapture, toPaypalValue } from "@/features/paypal/server/client";
import { fulfillOrder } from "@/features/orders/server/fulfill";

const NOT_FOUND = { ok: false as const, error: "Order not found." };
const REFUNDABLE_STATUSES = new Set(["paid", "partially_refunded"]);

function orderId(value: unknown): string | null {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value) ? value : null;
}

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

function httpUrl(value: unknown): string | null {
  const s = text(value, 2000);
  if (!s) return null;
  try {
    const url = new URL(s);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export interface FulfillOrderInput {
  trackingNumber?: string;
  trackingCompany?: string;
  trackingUrl?: string;
  notifyCustomer?: boolean;
}

/** Fulfils every remaining item (single-location MVP) and optionally emails tracking. */
export async function fulfillOrderAction(id: unknown, input: FulfillOrderInput = {}): Promise<ActionResult> {
  const access = await requirePermission("orders");
  const oid = orderId(id);
  if (!oid) return NOT_FOUND;
  if (input.trackingUrl && !httpUrl(input.trackingUrl)) return { ok: false, error: "Enter a valid tracking URL." };
  try {
    return await fulfillOrder(oid, {
      trackingCompany: text(input.trackingCompany, 100),
      trackingNumber: text(input.trackingNumber, 100),
      trackingUrl: httpUrl(input.trackingUrl),
      notifyCustomer: input.notifyCustomer !== false,
      actor: "staff",
      actorUid: access.uid,
    });
  } catch (err) {
    return actionError(err, "Couldn't fulfil the order. Try again.");
  }
}

export interface RefundOrderInput {
  /** Minor units; defaults to everything not yet refunded. */
  amount?: number;
  reason?: string;
  restock?: boolean;
  /** Generated when the refund dialog opens and reused on retries of that same refund. */
  operationId?: string;
}

/** Refunds through the store's Stripe account, then records it (idempotent with the webhook). */
export async function refundOrderAction(id: unknown, input: RefundOrderInput = {}): Promise<ActionResult> {
  const access = await requirePermission("orders");
  const oid = orderId(id);
  if (!oid) return NOT_FOUND;
  const operationId = typeof input.operationId === "string" && /^[\w-]{8,64}$/.test(input.operationId) ? input.operationId : null;
  if (!operationId) return { ok: false, error: "Reopen the refund dialog and try again." };
  try {
    const order = orderFromDoc(await ordersCol().doc(oid).get());
    if (!order) return NOT_FOUND;
    if (!(order.stripePaymentIntentId || order.paypalCaptureId) || !REFUNDABLE_STATUSES.has(order.financialStatus)) {
      return { ok: false, error: "This order has no captured payment to refund." };
    }
    const refundable = order.totals.total - order.totals.refunded;
    const amount = input.amount === undefined ? refundable : Math.round(Number(input.amount));
    if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "Enter a refund amount greater than zero." };
    if (amount > refundable) {
      return { ok: false, error: `You can refund up to ${formatMoney(refundable, order.currencyCode)}.` };
    }
    const note = text(input.reason, 500);
    if (order.paymentGateway === "paypal" && order.paypalCaptureId) {
      const result = await refundPaypalOrder(order, order.paypalCaptureId, amount, operationId, note);
      if (!result.ok) return result;
      if (input.restock) await restockOrder(oid, access.uid);
      return { ok: true };
    }
    if (!order.stripePaymentIntentId) return { ok: false, error: "This order has no captured payment to refund." };
    const stripe = await getStoreStripe();
    if (!stripe) return { ok: false, error: "Connect Stripe in Settings → Payments to issue refunds." };

    let refund: Stripe.Refund;
    try {
      refund = await stripe.refunds.create(
        {
          payment_intent: order.stripePaymentIntentId,
          amount,
          metadata: { orderId: oid, operationId, ...(note ? { note } : {}) },
        },
        // One key per refund the operator intends (the dialog's operation id), so retrying after a
        // timeout returns the same Stripe refund instead of issuing a second one.
        { idempotencyKey: `refund-${oid}-${operationId}` },
      );
    } catch (err) {
      if ((err as { type?: string } | null)?.type !== "StripeIdempotencyError") throw err;
      // This dialog's refund already went through with other details: record that one, never a second.
      const existing = (await stripe.refunds.list({ payment_intent: order.stripePaymentIntentId, limit: 100 })).data.find(
        (r) => r.metadata?.operationId === operationId,
      );
      if (existing) {
        await recordRefund(oid, { stripeRefundId: existing.id, amount: existing.amount, note }, "staff");
        return {
          ok: false,
          error: `A refund of ${formatMoney(existing.amount, order.currencyCode)} from this dialog already went through and is now on the order.`,
        };
      }
      return { ok: false, error: "This refund was already sent with different details. Check Stripe before refunding again." };
    }
    if (refund.status === "failed" || refund.status === "canceled") {
      return { ok: false, error: "Stripe declined the refund. Check your Stripe dashboard." };
    }
    await recordRefund(oid, { stripeRefundId: refund.id, amount: refund.amount, note }, "staff");
    if (input.restock) await restockOrder(oid, access.uid);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't refund the order. Try again.");
  }
}

/** Refunds through PayPal under the dialog's operation id, so a retry after a timeout returns the same refund. */
async function refundPaypalOrder(
  order: Order,
  captureId: string,
  amount: number,
  operationId: string,
  note: string | null,
): Promise<ActionResult> {
  const creds = await readPaypalCredentials();
  if (!creds) return { ok: false, error: "Connect PayPal in Settings → Payments to refund this order." };
  let refund;
  try {
    refund = await refundCapture(
      creds,
      captureId,
      { currency_code: order.currencyCode, value: toPaypalValue(amount, order.currencyCode) },
      `refund-${order.id}-${operationId}`,
      note,
    );
  } catch (err) {
    if (err instanceof PaypalApiError && err.status === 422) {
      return { ok: false, error: `PayPal declined the refund (${err.issue ?? "unprocessable"}). Check your PayPal account.` };
    }
    throw err;
  }
  const refunded = fromPaypalValue(refund.amount?.value, order.currencyCode) ?? amount;
  if (refund.status === "PENDING") {
    // Recorded by the PAYMENT.CAPTURE.REFUNDED webhook once PayPal completes it; a pending refund can still fail.
    return { ok: false, error: `PayPal is still processing the refund of ${formatMoney(refunded, order.currencyCode)}. It shows on the order once PayPal completes it.` };
  }
  if (refund.status !== "COMPLETED") return { ok: false, error: "PayPal declined the refund. Check your PayPal account." };
  const inserted = await recordRefund(order.id, { paypalRefundId: refund.id, amount: refunded, note }, "staff");
  if (refunded !== amount) {
    return {
      ok: false,
      error: `A refund of ${formatMoney(refunded, order.currencyCode)} from this dialog already went through${inserted ? " and is now on the order" : ""}. Reopen the dialog to refund more.`,
    };
  }
  return { ok: true };
}

/** Adds a staff comment to the order timeline. */
export async function addOrderNoteAction(id: unknown, message: unknown): Promise<ActionResult> {
  await requirePermission("orders");
  const oid = orderId(id);
  const body = text(message, 2000);
  if (!oid) return NOT_FOUND;
  if (!body) return { ok: false, error: "Write a note first." };
  try {
    const ref = ordersCol().doc(oid);
    if (!(await ref.get()).exists) return NOT_FOUND;
    await ref.update({
      timeline: FieldValue.arrayUnion(timelineEvent("note", body, "staff")),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

/** Sets the order's own note (Shopify's "Notes" card). */
export async function setOrderNoteAction(id: unknown, note: unknown): Promise<ActionResult> {
  await requirePermission("orders");
  const oid = orderId(id);
  if (!oid) return NOT_FOUND;
  try {
    const ref = ordersCol().doc(oid);
    if (!(await ref.get()).exists) return NOT_FOUND;
    await ref.update({ note: text(note, 5000), updatedAt: new Date().toISOString() });
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function setOrderTagsAction(id: unknown, tags: unknown): Promise<ActionResult> {
  await requirePermission("orders");
  const oid = orderId(id);
  if (!oid) return NOT_FOUND;
  if (!Array.isArray(tags)) return { ok: false, error: "Tags must be a list." };
  const clean = Array.from(
    new Set(tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().slice(0, 255)).filter(Boolean)),
  ).slice(0, 250);
  try {
    const ref = ordersCol().doc(oid);
    if (!(await ref.get()).exists) return NOT_FOUND;
    await ref.update({ tags: clean, updatedAt: new Date().toISOString() });
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}
