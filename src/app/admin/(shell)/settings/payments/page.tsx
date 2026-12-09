import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { getPaymentSettings } from "@/features/payments/server/connection";
import { getStripeKeySource, getStripeWebhookUrl } from "@/features/payments/server/stripe-client";
import { STRIPE_WEBHOOK_EVENTS } from "@/features/payments/constants";
import { StripeConnectionPanel } from "@/features/payments/components/stripe-connection-panel";
import { getPaypalSettings } from "@/features/paypal/server/connection";
import { paypalBlocker } from "@/features/paypal/server/checkout";
import { PaypalPanel } from "@/features/paypal/components/paypal-panel";

export default async function PaymentsSettingsPage() {
  await requirePermission("settings");
  const [meta, keySource, webhookUrl, paypal, paypalIssue] = await Promise.all([
    getPaymentSettings(),
    getStripeKeySource(),
    getStripeWebhookUrl(),
    getPaypalSettings(),
    paypalBlocker(),
  ]);

  return (
    <AdminPage title="Payments" backHref="/admin/settings" backLabel="Settings" width="narrow">
      {isAdminConfigured() ? (
        <>
          <StripeConnectionPanel
            meta={meta}
            envFallback={!meta.connected && keySource === "env"}
            webhookUrl={webhookUrl}
            webhookEvents={STRIPE_WEBHOOK_EVENTS}
          />
          <PaypalPanel settings={paypal} blocker={paypalIssue} />
        </>
      ) : (
        <AdminCard title="Stripe">
          <p className="text-sm text-muted-foreground">
            Connecting Stripe needs the Firebase Admin SDK (<code>FIREBASE_ADMIN_*</code>) so the key can be stored
            securely. Until then, set <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code> in your
            environment.
          </p>
        </AdminCard>
      )}
    </AdminPage>
  );
}
