import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { formatMoney, type MinorUnits } from "@/lib/money";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import { sendNotification } from "@/features/notifications/server/send";
import { NOTIFICATION_META } from "@/features/notifications/templates";
import type { NotificationTemplateId } from "@/features/notifications/types";
import type { Fulfillment, Order } from "@/features/orders/types";
import { ordersCol, timelineEvent } from "@/features/orders/server/repo";

export async function orderStatusUrl(order: Pick<Order, "id" | "statusToken">): Promise<string> {
  return `${await getAppUrl()}/orders/${order.id}?key=${order.statusToken}`;
}

function firstName(order: Order): string {
  return (order.shippingAddress ?? order.billingAddress)?.firstName || "there";
}

/** Sends an order email and logs it on the timeline. Never throws: email must not break order handling. */
async function sendOrderEmail(order: Order, id: NotificationTemplateId, vars: Record<string, string>): Promise<boolean> {
  if (!order.email) return false;
  try {
    const result = await sendNotification({
      id,
      to: order.email,
      vars: { "customer.first_name": firstName(order), "order.name": order.name, ...vars },
    });
    if (!result.sent) return false;
    await ordersCol()
      .doc(order.id)
      .update({
        timeline: FieldValue.arrayUnion(
          timelineEvent("email_sent", `${NOTIFICATION_META[id].title} email was sent to ${order.email}.`),
        ),
      });
    return true;
  } catch (err) {
    console.error(`Sending ${id} for order ${order.id} failed`, err);
    return false;
  }
}

export async function sendOrderConfirmation(order: Order): Promise<boolean> {
  return sendOrderEmail(order, "order_confirmation", {
    "order.total": formatMoney(order.totals.total, order.currencyCode),
    "order.url": await orderStatusUrl(order),
  });
}

export async function sendShippingConfirmation(order: Order, fulfillment: Fulfillment): Promise<boolean> {
  return sendOrderEmail(order, "shipping_confirmation", {
    "fulfillment.tracking_company": fulfillment.trackingCompany ?? "",
    "fulfillment.tracking_number": fulfillment.trackingNumber ?? "",
    "fulfillment.tracking_url": fulfillment.trackingUrl ?? (await orderStatusUrl(order)),
  });
}

export async function sendRefundNotification(order: Order, amount: MinorUnits): Promise<boolean> {
  return sendOrderEmail(order, "refund", { "refund.amount": formatMoney(amount, order.currencyCode) });
}
