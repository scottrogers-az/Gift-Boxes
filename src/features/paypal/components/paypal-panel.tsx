"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, ToggleRow } from "@/features/settings/components/form-kit";
import type { PaypalSettings } from "@/features/paypal/constants";
import { connectPaypalAction, disconnectPaypalAction, setPaypalEnabledAction } from "@/features/paypal/server/actions";

export function PaypalPanel({ settings, blocker }: { settings: PaypalSettings; blocker: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [webhookError, setWebhookError] = useState<string | null>(null);

  function run(task: () => Promise<void>) {
    setError("");
    setNotice("");
    startTransition(async () => {
      await task();
      router.refresh();
    });
  }

  const connect = () =>
    run(async () => {
      const res = await connectPaypalAction({ clientId, clientSecret });
      if (!res.ok) return setError(res.error);
      setClientId("");
      setClientSecret("");
      setReplacing(false);
      setWebhookError(res.webhookError);
      setNotice(
        `Connected to PayPal${res.env === "sandbox" ? " (sandbox)" : ""}.${settings.enabled ? "" : " Switch it on below to offer it at checkout."}`,
      );
    });

  const toggle = (enabled: boolean) =>
    run(async () => {
      const res = await setPaypalEnabledAction(enabled);
      if (!res.ok) return setError(res.error);
      setNotice(enabled ? "PayPal is now offered in the cart." : "PayPal is switched off. Stripe stays your checkout.");
    });

  const disconnect = () =>
    run(async () => {
      const res = await disconnectPaypalAction();
      setConfirmDisconnect(false);
      if (!res.ok) return setError(res.error);
      setWebhookError(null);
      setNotice("PayPal disconnected. Refund earlier PayPal orders from your PayPal account.");
    });

  const form = (
    <div className="space-y-3">
      <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted-foreground">
        <li>
          Open the{" "}
          <a
            href="https://developer.paypal.com/dashboard/applications"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 underline underline-offset-2"
          >
            PayPal developer dashboard <ExternalLink className="size-3" />
          </a>
          , choose Live (or Sandbox to test) and create a REST app.
        </li>
        <li>Copy its Client ID and Secret here. Sandbox or live is detected from the keys.</li>
      </ol>
      <Field label="Client ID">
        {(id) => <Input id={id} value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />}
      </Field>
      <Field label="Secret">
        {(id) => (
          <Input
            id={id}
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </Field>
      <div className="flex gap-2">
        <Button onClick={connect} disabled={pending || !clientId.trim() || !clientSecret.trim()}>
          {pending ? "Connecting…" : "Connect PayPal"}
        </Button>
        {replacing && (
          <Button variant="ghost" onClick={() => setReplacing(false)} disabled={pending}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <FormMessage error={error} notice={notice} />
      <AdminCard
        title="PayPal"
        description="Optional. Adds a “Pay with PayPal” button to the cart, next to your Stripe checkout. Useful where Stripe isn't available or shoppers prefer PayPal. Money goes to your own PayPal account."
        actions={
          settings.connected ? (
            <div className="flex gap-1.5">
              {settings.env === "sandbox" && <AdminBadge tone="info">Sandbox</AdminBadge>}
              <AdminBadge tone={settings.enabled ? "success" : "neutral"}>{settings.enabled ? "On" : "Off"}</AdminBadge>
            </div>
          ) : (
            <AdminBadge>Not connected</AdminBadge>
          )
        }
      >
        {settings.connected && !replacing ? (
          <div className="space-y-4">
            <dl className="grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Client ID</dt>
                <dd className="font-mono">…{settings.clientIdLast4}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Webhook</dt>
                <dd>{settings.webhookId ? "Registered" : "Not registered (refunds made in PayPal won't sync)"}</dd>
              </div>
            </dl>
            {webhookError && <p className="text-[13px] text-amber-700 dark:text-amber-400">{webhookError}</p>}
            <ToggleRow
              label="Offer PayPal at checkout"
              description="Shoppers pick their country and shipping in the cart, then pay on PayPal. Stripe stays the main Check out button."
              checked={settings.enabled}
              onChange={toggle}
              disabled={pending}
            />
            {settings.enabled && blocker && (
              <p className="text-[13px] text-amber-700 dark:text-amber-400">Hidden from the cart: {blocker}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setReplacing(true)} disabled={pending}>
                Change credentials
              </Button>
              {confirmDisconnect ? (
                <Button size="sm" variant="destructive" onClick={disconnect} disabled={pending}>
                  Confirm disconnect
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmDisconnect(true)} disabled={pending}>
                  Disconnect
                </Button>
              )}
            </div>
          </div>
        ) : (
          form
        )}
      </AdminCard>
    </>
  );
}
