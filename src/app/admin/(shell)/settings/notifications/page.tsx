import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { requirePermission } from "@/features/staff/server/access";
import { getNotificationSettings } from "@/features/settings/server/loaders";
import { isEmailConfigured } from "@/features/notifications/server/send";
import { NOTIFICATION_META } from "@/features/notifications/templates";
import { NOTIFICATION_TEMPLATE_IDS } from "@/features/notifications/types";
import { NotificationSenderForm } from "@/features/notifications/components/notification-sender-form";

const GROUPS = ["Orders", "Customers"] as const;

export default async function NotificationsPage() {
  await requirePermission("settings");
  const settings = await getNotificationSettings();

  return (
    <AdminPage title="Notifications" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <NotificationSenderForm
        initial={{ senderName: settings.senderName, replyTo: settings.replyTo }}
        emailConfigured={isEmailConfigured()}
      />
      {GROUPS.map((group) => (
        <AdminCard key={group} title={`${group} notifications`} padded={false}>
          <ul className="divide-y border-t">
            {NOTIFICATION_TEMPLATE_IDS.filter((id) => NOTIFICATION_META[id].group === group).map((id) => (
              <li key={id}>
                <Link
                  href={`/admin/settings/notifications/${id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {NOTIFICATION_META[id].title}
                      {!settings.templates[id].enabled && <AdminBadge>Off</AdminBadge>}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">{NOTIFICATION_META[id].description}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </AdminCard>
      ))}
    </AdminPage>
  );
}
