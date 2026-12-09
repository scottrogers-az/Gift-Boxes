import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getNotificationSettings, getStoreSettings } from "@/features/settings/server/loaders";
import { storeTemplateVars } from "@/features/settings/template-vars";
import { formatMoney, toMinor } from "@/lib/money";
import { isEmailConfigured } from "@/features/notifications/server/send";
import {
  NOTIFICATION_META,
  NOTIFICATION_VARIABLES,
  SAMPLE_NOTIFICATION_VARIABLES,
} from "@/features/notifications/templates";
import { NOTIFICATION_TEMPLATE_IDS, type NotificationTemplateId } from "@/features/notifications/types";
import { NotificationTemplateEditor } from "@/features/notifications/components/notification-template-editor";

export default async function NotificationTemplatePage({
  params,
}: {
  params: Promise<{ template: string }>;
}) {
  await requirePermission("settings");
  const { template } = await params;
  if (!(NOTIFICATION_TEMPLATE_IDS as readonly string[]).includes(template)) notFound();
  const id = template as NotificationTemplateId;
  const [settings, store] = await Promise.all([getNotificationSettings(), getStoreSettings()]);

  return (
    <AdminPage
      title={NOTIFICATION_META[id].title}
      subtitle={NOTIFICATION_META[id].description}
      backHref="/admin/settings/notifications"
      backLabel="Notifications"
    >
      <NotificationTemplateEditor
        id={id}
        initial={settings.templates[id]}
        variables={NOTIFICATION_VARIABLES[id]}
        previewVars={{
          ...SAMPLE_NOTIFICATION_VARIABLES,
          "order.total": formatMoney(toMinor(64, store.currencyCode), store.currencyCode),
          "refund.amount": formatMoney(toMinor(32, store.currencyCode), store.currencyCode),
          ...storeTemplateVars(store),
        }}
        emailConfigured={isEmailConfigured()}
      />
    </AdminPage>
  );
}
