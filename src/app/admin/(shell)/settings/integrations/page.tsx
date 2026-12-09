import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getIntegrationSettings } from "@/features/integrations/server/settings";
import { IntegrationsPanel } from "@/features/integrations/components/integrations-panel";

export default async function IntegrationsSettingsPage() {
  await requirePermission("settings");
  const settings = await getIntegrationSettings();
  return (
    <AdminPage title="Integrations" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <IntegrationsPanel initial={settings} />
    </AdminPage>
  );
}
