import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { AUTOMATIONS, AUTOMATION_TYPES } from "@/features/email/automations";
import { campaignIssues } from "@/features/email/review";
import { ensureAutomation } from "@/features/email/server/automations";
import { AutomationCard } from "@/features/email/components/automation-card";

export default async function AutomationsPage() {
  const access = await requirePermission("marketing");
  if (!isAdminConfigured()) {
    return (
      <AdminPage title="Automations" backHref="/admin/marketing" backLabel="Marketing">
        <AdminCard>
          <p className="text-sm text-muted-foreground">Automations need the Firebase Admin SDK (FIREBASE_ADMIN_*).</p>
        </AdminCard>
      </AdminPage>
    );
  }
  const [store, qstash, automations] = await Promise.all([
    getStoreSettings(),
    isQStashVerified(),
    Promise.all(AUTOMATION_TYPES.map((t) => ensureAutomation(t, access.uid))),
  ]);

  return (
    <AdminPage
      title="Automations"
      subtitle="Emails that send themselves when customers take an action."
      backHref="/admin/marketing"
      backLabel="Marketing"
    >
      <div className="space-y-4">
        {automations.map(({ type, settings, campaign }) => {
          const meta = AUTOMATIONS[type];
          const note =
            type === "abandoned_checkout"
              ? `${qstash ? "" : "Needs QStash (Settings → Background jobs). "}Stores that connected Stripe before this feature must reconnect in Settings → Payments so Stripe sends expired checkouts. Only signed-in shoppers can be reminded: Stripe doesn't share the email guests type at checkout.`
              : qstash
                ? null
                : "Without QStash, welcome emails can only go out straight away (no delay).";
          return (
            <AutomationCard
              key={type}
              type={type}
              title={meta.title}
              description={meta.description}
              trigger={meta.trigger}
              delays={meta.delays}
              initial={settings}
              campaignId={campaign.id}
              stats={{ sent: campaign.stats.sent, orders: campaign.stats.orders, sales: campaign.stats.sales }}
              currencyCode={store.currencyCode}
              issues={campaignIssues(campaign)}
              note={note}
            />
          );
        })}
      </div>
    </AdminPage>
  );
}
