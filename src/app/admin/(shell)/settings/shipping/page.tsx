import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getShippingSettings, getStoreSettings } from "@/features/settings/server/loaders";
import { ShippingSettingsForm } from "@/features/settings/components/shipping-settings-form";

export default async function ShippingSettingsPage() {
  await requirePermission("settings");
  const [shipping, store] = await Promise.all([getShippingSettings(), getStoreSettings()]);
  return (
    <AdminPage title="Shipping and delivery" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <ShippingSettingsForm initial={shipping} currency={store.currencyCode} />
    </AdminPage>
  );
}
