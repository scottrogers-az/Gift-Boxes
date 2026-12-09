import { notFound } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { getCustomerWithOrders } from "@/features/customers/server/details";
import { CustomerDetail } from "@/features/customers/components/customer-detail";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("customers");
  const { id } = await params;
  const [data, store] = await Promise.all([getCustomerWithOrders(id), getStoreSettings()]);
  if (!data) notFound();
  return (
    <CustomerDetail
      customer={data.customer}
      orders={data.orders}
      currencyCode={store.currencyCode}
      timeZone={store.timezone}
    />
  );
}
