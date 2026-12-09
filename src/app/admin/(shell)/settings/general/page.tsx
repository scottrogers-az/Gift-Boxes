import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { timezoneOptions } from "@/features/settings/options";
import { GeneralSettingsForm } from "@/features/settings/components/general-settings-form";

export default async function GeneralSettingsPage() {
  await requirePermission("settings");
  const store = await getStoreSettings();

  return (
    <AdminPage title="General" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <GeneralSettingsForm initial={store} timezones={timezoneOptions(store.timezone)} />
    </AdminPage>
  );
}
