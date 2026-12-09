import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import { SALES_POP_FEED, anonymisedBuyer, type SalesPopEntry } from "@/features/orders/sales-pop";
import type { Order } from "@/features/orders/types";

export function salesPopFeedCol() {
  return getAdminDb().collection(SALES_POP_FEED);
}

/** Copies only what the toast shows, so `orders` can stay staff-only. */
export async function writeSalesPopEntry(order: Order): Promise<void> {
  const line = order.lineItems[0];
  if (!line) return;
  const address = order.shippingAddress ?? order.billingAddress;
  const entry: Omit<SalesPopEntry, "id"> = {
    buyer: anonymisedBuyer(address?.firstName ?? null, address?.lastName ?? null),
    city: address?.city ?? null,
    productTitle: line.title,
    productImage: line.imageSrc,
    createdAt: order.createdAt,
    source: "order",
  };
  await salesPopFeedCol().doc(order.id).set(entry);
}
