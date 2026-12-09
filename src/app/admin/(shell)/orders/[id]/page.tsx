import { notFound } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { getOrder } from "@/features/orders/server/repo";
import { OrderDetail } from "@/features/orders/components/admin/order-detail";
import { getSupplierOrder } from "@/features/fulfillment/server/orders";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders");
  const { id } = await params;
  const [order, store, supplierOrder] = await Promise.all([getOrder(id), getStoreSettings(), getSupplierOrder(id)]);
  if (!order) notFound();
  return <OrderDetail order={order} timeZone={store.timezone} supplierOrder={supplierOrder} />;
}
