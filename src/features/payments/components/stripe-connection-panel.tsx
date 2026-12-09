"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormMessage } from "@/features/settings/components/form-kit";
import { STRIPE_REQUIRED_SCOPES } from "@/features/payments/constants";
import {
  connectStripe,
  disconnectStripe,
  saveStripeWebhookSecret,
} from "@/features/payments/server/actions";
import type { PaymentSettings } from "@/features/settings/types";

export interface StripeConnectionPanelProps {
  meta: PaymentSettings;
  envFallback: boolean;
  webhookUrl: string;
  webhookEvents: readonly string[];
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-neutral-50 px-3 py-2 dark:bg-neutral-900">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-xs">{value}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(value).catch(() => {});
          setCopied(true);
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}

export function StripeConnectionPanel({ meta, envFallback, webhookUrl, webhookEvents }: StripeConnectionPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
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
      const result = await connectStripe(key);
      if (!result.ok) return setError(result.error);
      setKey("");
      setWebhookError(result.webhookError);
      setNotice(
        result.ready
          ? `Connected${result.accountName ? ` to ${result.accountName}` : ""}. Payments are live.`
          : "Key saved. One more step: set up the webhook below.",
      );
    });

  const saveSecret = () =>
    run(async () => {
      const result = await saveStripeWebhookSecret(secret);
      if (!result.ok) return setError(result.error);
      setSecret("");
      setWebhookError(null);
      setNotice("Webhook set up. Payments are live.");
    });

  const disconnect = () => {
    if (!confirm("Disconnect Stripe? Checkout stops working until you connect again.")) return;
    run(async () => {
      const result = await disconnectStripe();
      if (!result.ok) return setError(result.error);
      setWebhookError(null);
      setNotice("Stripe disconnected.");
    });
  };

  return (
    <>
      <FormMessage error={error} notice={notice} />

      <AdminCard
        title="Stripe"
        description="Accept cards, wallets and local payment methods with your own Stripe account. Money goes straight to you."
        actions={
          meta.connected ? (
            <div className="flex gap-1.5">
              {!meta.livemode && <AdminBadge tone="info">Test mode</AdminBadge>}
              <AdminBadge tone={meta.ready ? "success" : "attention"}>{meta.ready ? "Active" : "Webhook pending"}</AdminBadge>
            </div>
          ) : (
            <AdminBadge>Not connected</AdminBadge>
          )
        }
      >
        {meta.connected ? (
          <div className="space-y-4">
            <dl className="grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Account</dt>
                <dd>{meta.accountName ?? meta.accountId ?? "Stripe account"}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Restricted key</dt>
                <dd className="font-mono">…{meta.keyLast4}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Mode</dt>
                <dd>{meta.livemode ? "Live" : "Test"}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Connected</dt>
                <dd>{meta.connectedAt ? new Date(meta.connectedAt).toLocaleDateString() : "—"}</dd>
              </div>
            </dl>
            {meta.ready ? (
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                Checkout uses this account and Stripe notifies the store about payments, refunds and disputes.
              </p>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                The key is saved, but Stripe can&apos;t tell the store about payments until the webhook below is set up.
              </p>
            )}
            <Button type="button" variant="destructive" size="sm" onClick={disconnect} disabled={pending}>
              Disconnect
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {envFallback && (
              <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:bg-sky-950 dark:text-sky-200">
                Payments currently use <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code> from the
                environment. Connecting a restricted key here takes over from them.
              </p>
            )}
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>
                In Stripe, open{" "}
                <a
                  href="https://dashboard.stripe.com/apikeys/create"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-foreground underline"
                >
                  Developers → API keys → Create restricted key <ExternalLink className="size-3" />
                </a>
              </li>
              <li>Name it after your store and grant these permissions:</li>
            </ol>
            <ul className="grid gap-1.5 pl-5 text-[13px] sm:grid-cols-2">
              {STRIPE_REQUIRED_SCOPES.map((s) => (
                <li key={s.resource}>
                  {s.resource}{" "}
                  <span className="text-xs text-muted-foreground">
                    · {s.access}
                    {s.optional ? " · optional (shows your account name)" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Use a test key (<code>rk_test_</code>) to try things out and switch to a live key (<code>rk_live_</code>) when
              you launch. Full secret keys (<code>sk_</code>) are refused so the store only gets the access it needs.
            </p>
            <Field label="Restricted key">
              {(id) => (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id={id}
                    type="password"
                    autoComplete="off"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="rk_test_…"
                    className="font-mono"
                  />
                  <Button type="button" onClick={connect} disabled={pending || !key.trim()}>
                    {pending ? "Connecting…" : "Connect"}
                  </Button>
                </div>
              )}
            </Field>
          </div>
        )}
      </AdminCard>

      <AdminCard
        title="Webhook"
        description="Stripe calls this URL when a payment succeeds, a refund is issued or a dispute opens. It's created on your Stripe account automatically when you connect."
      >
        <div className="space-y-3">
          <CopyRow label="Endpoint URL" value={webhookUrl} />
          <div>
            <p className="mb-1 text-[11px] text-muted-foreground">Events</p>
            <ul className="flex flex-wrap gap-1.5">
              {webhookEvents.map((e) => (
                <li key={e} className="rounded-md bg-neutral-100 px-2 py-0.5 font-mono text-[11px] dark:bg-neutral-800">
                  {e}
                </li>
              ))}
            </ul>
          </div>
          {webhookError && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {webhookError}
            </p>
          )}
          {meta.connected && !meta.ready && (
            <div className="space-y-2 border-t pt-3">
              <p className="text-[13px]">
                Set it up by hand: in Stripe open <strong>Developers → Webhooks → Add endpoint</strong>, enter the URL and
                events above, then paste the endpoint&apos;s signing secret. For local testing, run{" "}
                <code className="text-xs">stripe listen --forward-to localhost:3000/api/webhooks/stripe</code> and paste
                the secret it prints.
              </p>
              <Field label="Signing secret">
                {(id) => (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id={id}
                      type="password"
                      autoComplete="off"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      placeholder="whsec_…"
                      className="font-mono"
                    />
                    <Button type="button" onClick={saveSecret} disabled={pending || !secret.trim()}>
                      Save
                    </Button>
                  </div>
                )}
              </Field>
            </div>
          )}
        </div>
      </AdminCard>
    </>
  );
}
