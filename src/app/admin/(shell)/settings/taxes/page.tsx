import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getTaxSettings } from "@/features/settings/server/loaders";
import { TaxSettingsForm } from "@/features/settings/components/tax-settings-form";

export default async function TaxSettingsPage() {
  await requirePermission("settings");
  return (
    <AdminPage title="Taxes and duties" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <TaxSettingsForm initial={await getTaxSettings()} />
    </AdminPage>
  );
}
