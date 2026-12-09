import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getBackInStockSettings } from "@/features/not-plugins/server/settings";
import { backInStockOverview } from "@/features/not-plugins/server/back-in-stock";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { isEmailConfigured } from "@/features/notifications/server/send";
import { BackInStockSettingsForm } from "@/features/not-plugins/components/back-in-stock-settings-form";

export default async function BackInStockPage() {
  await requirePermission("marketing");
  const [settings, overview, qstashVerified] = await Promise.all([
    getBackInStockSettings(),
    backInStockOverview().catch(() => ({ waiting: 0, sent: 0, top: [] })),
    isQStashVerified(),
  ]);
  return (
    <AdminPage
      title="Back in stock"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <BackInStockSettingsForm
        initial={settings}
        overview={overview}
        qstashVerified={qstashVerified}
        emailConfigured={isEmailConfigured()}
      />
    </AdminPage>
  );
}
