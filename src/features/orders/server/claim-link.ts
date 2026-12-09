import "server-only";

import { isAdminConfigured } from "@/lib/firebase/admin";
import { getCheckoutSettings } from "@/features/settings/server/loaders";
import { getOrder, isValidStatusToken } from "@/features/orders/server/repo";
import type { OrderClaim } from "@/features/orders/claim";

export interface ClaimableOrder {
  claim: OrderClaim;
  name: string;
  email: string;
}

/** Resolves `?order=&key=` from an order-status "Create account" link; null unless valid and unclaimed. */
export async function resolveClaimableOrder(orderId: unknown, key: unknown): Promise<ClaimableOrder | null> {
  if (typeof orderId !== "string" || typeof key !== "string" || !isAdminConfigured()) return null;
  if ((await getCheckoutSettings()).customerAccounts === "disabled") return null;
  const order = await getOrder(orderId).catch(() => null);
  if (!order || order.uid || !order.email || !isValidStatusToken(order, key)) return null;
  return { claim: { orderId, key }, name: order.name, email: order.email };
}
