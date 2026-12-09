import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getSessionUser } from "@/features/staff/server/access";
import { canUserViewOrder, getOrder, isValidStatusToken } from "@/features/orders/server/repo";
import { OrderStatus } from "@/features/orders/components/order-status";
import { getCheckoutSettings } from "@/features/settings/server/loaders";

export const metadata: Metadata = { title: "Order status" };

/** Shopify-style order status page, opened from the confirmation email link (`?key=`). */
export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
}) {
  await requireStorefrontPreview({ passwordGate: false });
  if (!isAdminConfigured()) notFound();
  const [{ id }, { key }] = await Promise.all([params, searchParams]);
  const order = await getOrder(id);
  if (!order) notFound();
  const [user, checkout] = await Promise.all([getSessionUser(), getCheckoutSettings()]);
  if (!isValidStatusToken(order, key) && !canUserViewOrder(order, user)) notFound();
  return <OrderStatus order={order} accountPrompt={!user && !order.uid && checkout.customerAccounts !== "disabled"} />;
}
