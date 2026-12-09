import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { getFulfillmentSettings } from "@/features/fulfillment/server/settings";
import { getSwitchBlockers } from "@/features/fulfillment/server/switch";
import { isSupplierProvider } from "@/features/fulfillment/types";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { FulfillmentSettingsPanel } from "@/features/fulfillment/components/fulfillment-settings-panel";

export default async function FulfillmentSettingsPage() {
  await requirePermission("settings");

  if (!isAdminConfigured()) {
    return (
      <AdminPage title="Fulfilment" backHref="/admin/settings" backLabel="Settings" width="narrow">
        <AdminCard title="Fulfilment">
          <p className="text-sm text-muted-foreground">
            Connecting a supplier needs the Firebase Admin SDK (<code>FIREBASE_ADMIN_*</code>) so its key can be stored
            securely.
          </p>
        </AdminCard>
      </AdminPage>
    );
  }

  const [settings, blockers, qstashVerified] = await Promise.all([
    getFulfillmentSettings(),
    getSwitchBlockers(),
    isQStashVerified(),
  ]);

  return (
    <AdminPage title="Fulfilment" backHref="/admin/settings" backLabel="Settings" width="narrow">
      {isSupplierProvider(settings.model) && !qstashVerified && (
        <AdminCard className="mb-4">
          <p className="text-sm">
            Connect QStash to keep supplier stock, costs and missed tracking in sync every day. Tracking webhooks work
            without it.{" "}
            <Link href="/admin/settings/background-jobs" className="font-medium underline underline-offset-2">
              Set up background jobs
            </Link>
          </p>
        </AdminCard>
      )}
      <FulfillmentSettingsPanel
        settings={settings}
        liveProducts={blockers.liveProducts}
        openSupplierOrders={blockers.openSupplierOrders}
      />
    </AdminPage>
  );
}
