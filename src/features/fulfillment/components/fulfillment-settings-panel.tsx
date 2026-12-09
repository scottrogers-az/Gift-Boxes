"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, RadioGroup } from "@/features/settings/components/form-kit";
import {
  archiveProductsToSwitch,
  connectSupplier,
  saveSupplierOrderMode,
  switchToOwnInventory,
} from "@/features/fulfillment/server/actions";
import {
  FULFILLMENT_MODEL_INFO,
  type FulfillmentModel,
  type FulfillmentSettings,
  type SupplierOrderMode,
  type SupplierProvider,
} from "@/features/fulfillment/types";
import { cn } from "@/lib/utils";

const MODELS: FulfillmentModel[] = ["own", "cj", "printful"];

const KEY_HELP: Record<SupplierProvider, { label: string; placeholder: string; help: string }> = {
  cj: {
    label: "CJ API key",
    placeholder: "Paste your CJ API key",
    help: "In CJ Dropshipping, open My CJ → Authorization → API and generate an API key.",
  },
  printful: {
    label: "Printful private token",
    placeholder: "Paste your Printful token",
    help: "In Printful, open Settings → Stores, add a \"Manual order platform / API\" store, then create a private token for it at developers.printful.com with the orders, sync products and webhooks scopes.",
  },
};

export interface FulfillmentSettingsPanelProps {
  settings: FulfillmentSettings;
  liveProducts: number;
  openSupplierOrders: number;
}

export function FulfillmentSettingsPanel({ settings, liveProducts, openSupplierOrders }: FulfillmentSettingsPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<FulfillmentModel>(settings.model);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const current = settings.model;
  const switching = selected !== current;
  const blocked = liveProducts > 0 || openSupplierOrders > 0;

  function run(task: () => Promise<void>) {
    setError("");
    setNotice("");
    startTransition(async () => {
      await task();
      router.refresh();
    });
  }

  const archive = () => {
    if (!confirm(`Archive ${liveProducts} product${liveProducts === 1 ? "" : "s"}? They leave the store but aren't deleted.`)) return;
    run(async () => {
      const result = await archiveProductsToSwitch();
      if (!result.ok) return setError(result.error);
      setNotice(`Archived ${result.archived} product${result.archived === 1 ? "" : "s"}.`);
    });
  };

  const connect = (provider: SupplierProvider) =>
    run(async () => {
      const result = await connectSupplier(provider, key);
      if (!result.ok) return setError(result.error);
      setKey("");
      setNotice(
        `Connected${result.accountName ? ` to ${result.accountName}` : ""}.${result.webhookError ? ` ${result.webhookError}` : ""}`,
      );
    });

  const toOwn = () =>
    run(async () => {
      const result = await switchToOwnInventory();
      if (!result.ok) return setError(result.error);
      setNotice("The store now uses its own inventory.");
    });

  const setOrderMode = (orderMode: SupplierOrderMode) =>
    run(async () => {
      const result = await saveSupplierOrderMode(orderMode);
      if (!result.ok) setError(result.error);
    });

  return (
    <>
      <FormMessage error={error} notice={notice} />

      <AdminCard
        title="How this store fulfils orders"
        description="Each store uses one model. To run more than one, deploy another store."
      >
        <div className="grid gap-2.5">
          {MODELS.map((model) => {
            const info = FULFILLMENT_MODEL_INFO[model];
            const active = selected === model;
            return (
              <label
                key={model}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  active ? "border-neutral-900 dark:border-white" : "hover:bg-neutral-50 dark:hover:bg-neutral-900",
                )}
              >
                <input
                  type="radio"
                  name="model"
                  value={model}
                  checked={active}
                  onChange={() => {
                    setSelected(model);
                    setError("");
                    setNotice("");
                  }}
                  className="mt-1 accent-neutral-900 dark:accent-white"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {info.label}
                    {info.supplier && <span className="font-normal text-muted-foreground">· {info.supplier}</span>}
                    {model === current && <AdminBadge tone="success">Current</AdminBadge>}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{info.description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </AdminCard>

      {switching && blocked && (
        <AdminCard title={`Before switching to ${FULFILLMENT_MODEL_INFO[selected].label.toLowerCase()}`}>
          <ul className="space-y-3 text-sm">
            {liveProducts > 0 && (
              <li className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {liveProducts} active or draft product{liveProducts === 1 ? "" : "s"} belong to the current model.
                </span>
                <Button type="button" size="sm" variant="outline" onClick={archive} disabled={pending}>
                  Archive {liveProducts} product{liveProducts === 1 ? "" : "s"}
                </Button>
              </li>
            )}
            {openSupplierOrders > 0 && (
              <li>
                {openSupplierOrders} supplier order{openSupplierOrders === 1 ? " is" : "s are"} still open. Send or cancel
                {openSupplierOrders === 1 ? " it" : " them"} from Orders first.
              </li>
            )}
          </ul>
        </AdminCard>
      )}

      {switching && !blocked && selected === "own" && (
        <AdminCard title="Switch to own inventory">
          <p className="mb-3 text-sm text-muted-foreground">
            This disconnects {FULFILLMENT_MODEL_INFO[current].supplier}. You&apos;ll add products and fulfil orders yourself.
          </p>
          <Button type="button" size="sm" onClick={toOwn} disabled={pending}>
            Switch to own inventory
          </Button>
        </AdminCard>
      )}

      {switching && !blocked && selected !== "own" && (
        <AdminCard title={`Connect ${FULFILLMENT_MODEL_INFO[selected].supplier}`}>
          <div className="space-y-3">
            <Field label={KEY_HELP[selected].label} hint={KEY_HELP[selected].help}>
              {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="off"
                value={key}
                placeholder={KEY_HELP[selected].placeholder}
                onChange={(e) => setKey(e.target.value)}
              />
              )}
            </Field>
            <Button type="button" size="sm" onClick={() => connect(selected)} disabled={pending || !key.trim()}>
              {pending ? "Connecting…" : "Connect and switch"}
            </Button>
          </div>
        </AdminCard>
      )}

      {!switching && current !== "own" && (
        <>
          <AdminCard
            title={FULFILLMENT_MODEL_INFO[current].supplier ?? ""}
            actions={
              <AdminBadge tone={settings.webhookReady ? "success" : "attention"}>
                {settings.webhookReady ? "Connected" : "Tracking updates pending"}
              </AdminBadge>
            }
          >
            <dl className="grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Account</dt>
                <dd>{settings.accountName ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Key</dt>
                <dd className="font-mono">…{settings.keyLast4}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-start">
                <dt className="text-muted-foreground">Connected</dt>
                <dd>{settings.connectedAt ? settings.connectedAt.slice(0, 10) : "—"}</dd>
              </div>
            </dl>
            {settings.webhookReady ? (
              <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                The supplier tells the store when orders ship, and the customer gets the tracking email.
              </p>
            ) : (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                The supplier can&apos;t send tracking updates to this store yet (it was connected from localhost, or
                registering the webhook failed). Reconnect below from the deployed store. The daily sync still picks up
                shipped orders.
              </p>
            )}
            <div className="mt-4 space-y-3 border-t pt-4">
              <Field label={`Reconnect or update the ${KEY_HELP[current].label}`} hint="Use this after changing the key, or to turn on tracking updates.">
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="off"
                    value={key}
                    placeholder={KEY_HELP[current].placeholder}
                    onChange={(e) => setKey(e.target.value)}
                  />
                )}
              </Field>
              <Button type="button" size="sm" variant="outline" onClick={() => connect(current)} disabled={pending || !key.trim()}>
                {pending ? "Reconnecting…" : "Reconnect"}
              </Button>
            </div>
          </AdminCard>

          <AdminCard title="Sending orders" description="Sending an order charges your supplier balance or card.">
            <RadioGroup
              name="orderMode"
              value={settings.orderMode}
              onChange={setOrderMode}
              options={[
                {
                  value: "review",
                  label: "Review first",
                  description: "Paid orders wait on the order page until you click Send.",
                },
                {
                  value: "auto",
                  label: "Send automatically",
                  description: "Paid orders go to the supplier straight away.",
                },
              ]}
            />
          </AdminCard>
        </>
      )}
    </>
  );
}
