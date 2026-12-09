"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { AutomationSettings, AutomationType } from "@/features/email/automations";
import { saveAutomationAction } from "@/features/email/server/automation-actions";

const selectClass = "h-9 rounded-lg border border-input bg-transparent px-2 text-sm";

export function AutomationCard({
  type,
  title,
  description,
  trigger,
  delays,
  initial,
  campaignId,
  stats,
  currencyCode,
  issues,
  note,
}: {
  type: AutomationType;
  title: string;
  description: string;
  trigger: string;
  delays: { value: number; label: string }[];
  initial: AutomationSettings;
  campaignId: string;
  stats: { sent: number; orders: number; sales: number };
  currencyCode: string;
  issues: string[];
  note: string | null;
}) {
  const [settings, setSettings] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save(next: AutomationSettings) {
    setError("");
    startTransition(async () => {
      const res = await saveAutomationAction(type, next);
      if (res.ok) setSettings(res.settings);
      else setError(res.error);
    });
  }

  return (
    <AdminCard
      title={title}
      description={description}
      actions={settings.enabled ? <AdminBadge tone="success">On</AdminBadge> : <AdminBadge tone="neutral">Off</AdminBadge>}
    >
      <div className="space-y-4 text-sm">
        <p className="text-muted-foreground">{trigger}</p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            Send
            <select
              aria-label="Delay"
              className={selectClass}
              value={settings.delayMinutes}
              disabled={pending}
              onChange={(e) => save({ ...settings, delayMinutes: Number(e.target.value) })}
            >
              {delays.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {type === "abandoned_checkout" && (
            <label className="flex items-center gap-2">
              To
              <select
                aria-label="Recipients"
                className={selectClass}
                value={settings.sendTo}
                disabled={pending}
                onChange={(e) => save({ ...settings, sendTo: e.target.value === "all" ? "all" : "subscribed" })}
              >
                <option value="subscribed">Email subscribers only</option>
                <option value="all">Anyone who entered an email (check local law)</option>
              </select>
            </label>
          )}
        </div>
        <dl className="grid grid-cols-3 gap-4">
          <div>
            <dt className="text-[13px] text-muted-foreground">Sent</dt>
            <dd className="text-lg font-semibold tabular-nums">{stats.sent}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted-foreground">Orders</dt>
            <dd className="text-lg font-semibold tabular-nums">{stats.orders}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted-foreground">Sales</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatMoney(stats.sales, currencyCode)}</dd>
          </div>
        </dl>
        {issues.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
        {error && <p className="text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button render={<Link href={`/admin/marketing/campaigns/${campaignId}/edit`} />} nativeButton={false} variant="outline">
            Edit email
          </Button>
          <Button disabled={pending} onClick={() => save({ ...settings, enabled: !settings.enabled })}>
            {settings.enabled ? "Turn off" : "Turn on"}
          </Button>
        </div>
      </div>
    </AdminCard>
  );
}
