import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getCheckoutSettings } from "@/features/settings/server/loaders";
import { CheckoutSettingsForm } from "@/features/settings/components/checkout-settings-form";

export default async function CheckoutSettingsPage() {
  await requirePermission("settings");
  return (
    <AdminPage title="Checkout" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <CheckoutSettingsForm initial={await getCheckoutSettings()} />
    </AdminPage>
  );
}
