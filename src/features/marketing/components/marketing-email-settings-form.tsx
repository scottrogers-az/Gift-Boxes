"use client";

import Link from "next/link";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge, type BadgeTone } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, ToggleRow, useSettingsForm } from "@/features/settings/components/form-kit";
import { saveMarketingEmailSettings, setEmailTrackingAction } from "@/features/marketing/server/email-settings-actions";
import { useState } from "react";
import type { MarketingEmailSettings } from "@/features/marketing/email-settings";
import type { SenderState, SenderStatus } from "@/features/marketing/server/sender-status";

const SENDER_BADGE: Record<SenderState, { tone: BadgeTone; label: string }> = {
  verified: { tone: "success", label: "Verified" },
  pending: { tone: "attention", label: "Pending" },
  failed: { tone: "critical", label: "Failed" },
  not_added: { tone: "warning", label: "Not added" },
  public_domain: { tone: "critical", label: "Can't send" },
  not_configured: { tone: "neutral", label: "Not set up" },
  unknown: { tone: "info", label: "Unknown" },
};

export function MarketingEmailSettingsForm({
  initial,
  sender,
  senderName,
  storeAddress,
  qstashVerified,
  ai,
}: {
  initial: MarketingEmailSettings;
  sender: SenderStatus;
  senderName: string;
  storeAddress: string;
  qstashVerified: boolean;
  ai: { configured: boolean; spent: number };
}) {
  const form = useSettingsForm(initial, saveMarketingEmailSettings);
  const { value, update } = form;
  const badge = SENDER_BADGE[sender.state];
  const [tracking, setTracking] = useState(sender.tracking);
  const [trackingError, setTrackingError] = useState("");

  async function changeTracking(next: { open: boolean; click: boolean }) {
    if (!tracking) return;
    const previous = tracking;
    setTracking({ ...tracking, ...next });
    setTrackingError("");
    const res = await setEmailTrackingAction(next);
    if (!res.ok) {
      setTracking(previous);
      setTrackingError(res.error);
    }
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />

      <AdminCard title="Sender" actions={<AdminBadge tone={badge.tone}>{badge.label}</AdminBadge>}>
        <div className="space-y-2 text-sm">
          {sender.address && (
            <p>
              <span className="font-medium">{senderName}</span> &lt;{sender.address}&gt;
            </p>
          )}
          <p className="text-muted-foreground">{sender.detail}</p>
          <p className="text-muted-foreground">
            The sender name and reply-to address are set in{" "}
            <Link href="/admin/settings/notifications" className="underline underline-offset-2">
              Notifications
            </Link>
            ; the address itself is <code>RESEND_FROM_EMAIL</code>.
          </p>
        </div>
        {tracking && (
          <div className="mt-4 space-y-1 border-t pt-4">
            <ToggleRow
              label="Track opens"
              description="Adds a tiny image to measure opens, in every email from this domain. Opens are approximate; some mail apps load images automatically."
              checked={tracking.open}
              onChange={(open) => changeTracking({ open, click: tracking.click })}
            />
            <ToggleRow
              label="Track clicks"
              description="Routes links through Resend to count clicks, in every email from this domain (order emails included). Sales from emails are tracked either way."
              checked={tracking.click}
              onChange={(click) => changeTracking({ open: tracking.open, click })}
            />
            {trackingError && <p className="text-xs text-destructive">{trackingError}</p>}
          </div>
        )}
      </AdminCard>

      <AdminCard title="Subscriptions">
        <ToggleRow
          label="Double opt-in"
          description="New subscribers get an email asking them to confirm before they receive marketing. Recommended for the EU and UK. People who subscribed before you turn this on aren't asked."
          checked={value.doubleOptIn}
          onChange={(doubleOptIn) => update({ doubleOptIn })}
        />
      </AdminCard>

      <AdminCard title="Email footer" description="Every marketing email shows your postal address and an unsubscribe link, as anti-spam laws require.">
        <Field label="Postal address" hint={storeAddress ? `Leave blank to use your store address: ${storeAddress}` : "Add your store address in Settings → General, or enter one here."}>
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              maxLength={300}
              value={value.footerAddress}
              onChange={(e) => update({ footerAddress: e.target.value })}
            />
          )}
        </Field>
      </AdminCard>

      <AdminCard title="AI (images and Email Wizard)" description="AI images (Higgsfield) and the Email Wizard (OpenRouter) run on your own accounts and share this budget.">
        {ai.configured ? (
          <Field label="Monthly budget (USD)" hint={`$${ai.spent.toFixed(2)} used this month. AI images and the Email Wizard stop at the budget until next month or until you raise it.`}>
            {(id) => (
              <Input
                id={id}
                type="number"
                min={0}
                max={10000}
                step={1}
                value={value.aiMonthlyBudgetUsd}
                onChange={(e) => update({ aiMonthlyBudgetUsd: Math.max(0, Number(e.target.value) || 0) })}
                className="max-w-40"
              />
            )}
          </Field>
        ) : (
          <p className="text-sm text-muted-foreground">
            Add <code>HIGGSFIELD_API_KEY_ID</code> and <code>HIGGSFIELD_API_KEY_SECRET</code> (from cloud.higgsfield.ai) to generate email images with AI, or <code>OPENROUTER_API_KEY</code> for the Email Wizard.
          </p>
        )}
      </AdminCard>

      <AdminCard title="Background jobs">
        <p className="text-sm text-muted-foreground">
          {qstashVerified
            ? "QStash is connected."
            : "QStash isn't connected. It's needed to schedule campaigns and to send to more than 500 people."}{" "}
          <Link href="/admin/settings/background-jobs" className="underline underline-offset-2">
            Background jobs
          </Link>
        </p>
      </AdminCard>
    </>
  );
}
