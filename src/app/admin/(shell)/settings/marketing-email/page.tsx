import { AdminPage } from "@/components/admin/admin-page";
import { addressLines } from "@/components/admin/address-lines";
import { requirePermission } from "@/features/staff/server/access";
import { getNotificationSettings, getStoreSettings } from "@/features/settings/server/loaders";
import { getMarketingEmailSettings } from "@/features/marketing/server/email-settings";
import { getSenderStatus } from "@/features/marketing/server/sender-status";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { isHiggsfieldConfigured } from "@/lib/higgsfield/client";
import { isOpenRouterConfigured } from "@/lib/openrouter/client";
import { monthSpend } from "@/features/ai-images/server/jobs";
import { MarketingEmailSettingsForm } from "@/features/marketing/components/marketing-email-settings-form";

export default async function MarketingEmailSettingsPage() {
  await requirePermission("settings");
  const [settings, sender, notifications, store, qstashVerified, spent] = await Promise.all([
    getMarketingEmailSettings(),
    getSenderStatus(),
    getNotificationSettings(),
    getStoreSettings(),
    isQStashVerified(),
    isAdminConfigured() ? monthSpend() : Promise.resolve(0),
  ]);
  return (
    <AdminPage title="Marketing email" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <MarketingEmailSettingsForm
        initial={settings}
        sender={sender}
        senderName={notifications.senderName || store.name}
        storeAddress={addressLines(store.address).join(", ")}
        qstashVerified={qstashVerified}
        ai={{ configured: isHiggsfieldConfigured() || isOpenRouterConfigured(), spent }}
      />
    </AdminPage>
  );
}
