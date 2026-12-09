import type { Order } from "./types";

/** Tagged when the shipping rate paid doesn't cover the country shipped to (hosted Checkout offers every zone's rates). */
export const SHIPPING_REVIEW_TAG = "shipping-review";

/** Only orders whose payment has cleared can ship; a pending payment may still fail. */
const FULFILLABLE_STATUSES = new Set<Order["financialStatus"]>(["paid", "partially_refunded"]);

/** Why an order can't ship yet, or null when it can. */
export function fulfillmentBlocker(order: Pick<Order, "financialStatus" | "tags" | "cancelledAt">): string | null {
  if (order.cancelledAt) return "Cancelled orders can't be fulfilled.";
  if (!FULFILLABLE_STATUSES.has(order.financialStatus)) {
    return "The payment hasn't cleared yet. Fulfil once the order is marked paid.";
  }
  if (order.tags.includes(SHIPPING_REVIEW_TAG)) {
    return `The shipping rate paid doesn't cover the shipping country. Sort out the shipping charge with the customer, then remove the "${SHIPPING_REVIEW_TAG}" tag to fulfil.`;
  }
  return null;
}
