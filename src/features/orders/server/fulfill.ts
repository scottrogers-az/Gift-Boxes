import "server-only";
import { scheduleReviewRequest } from "@/features/reviews/server/requests";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { emitEvent } from "@/lib/events/emit";
import { orderFromDoc, ordersCol, timelineEvent } from "@/features/orders/server/repo";
import { sendShippingConfirmation } from "@/features/orders/server/notify";
import { fulfillmentBlocker } from "@/features/orders/constants";
import type { Fulfillment } from "@/features/orders/types";

export interface FulfillOptions {
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  notifyCustomer: boolean;
  actor: "staff" | "system";
  actorUid: string | null;
  /** A supplier that has already shipped: record it even if the order would be blocked from shipping now. */
  alreadyShipped?: boolean;
  /** Timeline wording, e.g. who shipped it. */
  shippedBy?: string;
}

/** Fulfils every remaining item (single-location MVP) and optionally emails tracking. */
export async function fulfillOrder(
  orderId: string,
  options: FulfillOptions,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ref = ordersCol().doc(orderId);
  const result = await getAdminDb().runTransaction(async (tx) => {
    const order = orderFromDoc(await tx.get(ref));
    if (!order) return { ok: false as const, error: "Order not found." };
    if (order.cancelledAt) return { ok: false as const, error: "Cancelled orders can't be fulfilled." };
    if (!options.alreadyShipped) {
      const blocker = fulfillmentBlocker(order);
      if (blocker) return { ok: false as const, error: blocker };
    }
    const remaining = order.lineItems.filter((l) => l.fulfillableQuantity > 0);
    if (remaining.length === 0) return { ok: false as const, error: "This order is already fulfilled." };
    const fulfillment: Fulfillment = {
      id: crypto.randomUUID(),
      status: "success",
      lineItems: remaining.map((l) => ({ lineItemId: l.id, quantity: l.fulfillableQuantity })),
      trackingCompany: options.trackingCompany,
      trackingNumber: options.trackingNumber,
      trackingUrl: options.trackingUrl,
      createdAt: new Date().toISOString(),
    };
    const tracking = fulfillment.trackingNumber
      ? ` Tracking: ${[fulfillment.trackingCompany, fulfillment.trackingNumber].filter(Boolean).join(" ")}.`
      : "";
    tx.update(ref, {
      lineItems: order.lineItems.map((l) => ({ ...l, fulfillableQuantity: 0 })),
      fulfillments: FieldValue.arrayUnion(fulfillment),
      fulfillmentStatus: "fulfilled",
      updatedAt: fulfillment.createdAt,
      timeline: FieldValue.arrayUnion(
        timelineEvent("fulfilled", `Items were ${options.shippedBy ? `shipped by ${options.shippedBy}` : "fulfilled"}.${tracking}`, options.actor),
      ),
    });
    return { ok: true as const, order: { ...order, fulfillmentStatus: "fulfilled" as const }, fulfillment };
  });
  if (!result.ok) return result;
  await emitEvent("order.fulfilled", {
    orderId,
    name: result.order.name,
    fulfillmentId: result.fulfillment.id,
    actorUid: options.actorUid,
  });
  if (options.notifyCustomer) await sendShippingConfirmation(result.order, result.fulfillment);
  await scheduleReviewRequest(result.order);
  return { ok: true };
}
