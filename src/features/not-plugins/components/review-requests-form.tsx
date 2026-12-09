"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import {
  Field,
  FormMessage,
  NativeSelect,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import {
  REVIEW_DELAY_OPTIONS,
  type ReviewRequestSettings,
} from "@/features/not-plugins/review-requests";
import {
  saveReviewRequestsAction,
  sendDueReviewRequestsAction,
} from "@/features/not-plugins/server/actions";

export function ReviewRequestsForm({
  initial,
  counts,
  qstashVerified,
  emailConfigured,
}: {
  initial: ReviewRequestSettings;
  counts: { scheduled: number; sent: number; due: number };
  qstashVerified: boolean;
  emailConfigured: boolean;
}) {
  const router = useRouter();
  const form = useSettingsForm(initial, saveReviewRequestsAction);
  const { value, update } = form;
  const [sending, startSending] = useTransition();
  const [runMessage, setRunMessage] = useState<string | null>(null);

  function sendNow() {
    setRunMessage(null);
    startSending(async () => {
      const res = await sendDueReviewRequestsAction();
      if (!res.ok) {
        setRunMessage(res.error);
        return;
      }
      const { sent, skipped, failed, deferred, more } = res.run;
      setRunMessage(
        `Sent ${sent}, skipped ${skipped}${failed ? `, ${failed} failed (retried next time)` : ""}.${deferred ? " Stopped: check that review requests are on and COOKIE_SECRET_CURRENT is set." : ""}${more ? " More are due: send again." : ""}`
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      {!emailConfigured && (
        <FormMessage error="Email isn't set up. Add RESEND_API_KEY and RESEND_FROM_EMAIL to send review requests." />
      )}
      <AdminCard
        title="Review requests"
        description="Emails customers a link to review what they bought, some days after their order is fulfilled. Reviews from the link show as from a verified buyer."
      >
        <div className="space-y-5">
          <ToggleRow
            label="Send review requests"
            description="Applies to orders fulfilled from now on."
            checked={value.enabled}
            onChange={(enabled) => update({ enabled })}
          />
          <Field label="Send after fulfilment">
            {(id) => (
              <NativeSelect
                id={id}
                value={String(value.delayDays)}
                options={REVIEW_DELAY_OPTIONS.map((d) => ({
                  value: String(d),
                  label: `${d} days`,
                }))}
                onChange={(e) => update({ delayDays: Number(e.target.value) })}
              />
            )}
          </Field>
          <ToggleRow
            label="Publish verified reviews straight away"
            description="Off: they wait for approval in Marketing → Reviews."
            checked={value.autoApprove}
            onChange={(autoApprove) => update({ autoApprove })}
          />
          <ToggleRow
            label="Only email marketing subscribers"
            description="Off: every customer gets one, except people who unsubscribed or whose address bounced."
            checked={value.onlySubscribers}
            onChange={(onlySubscribers) => update({ onlySubscribers })}
          />
          <p className="text-muted-foreground text-xs">
            Edit the email in{" "}
            <Link
              href="/admin/settings/notifications"
              className="underline underline-offset-2"
            >
              Settings → Notifications → Review request
            </Link>
            .
          </p>
        </div>
      </AdminCard>

      <AdminCard title="Sending">
        <div className="space-y-3 text-sm">
          <p>
            {counts.scheduled} scheduled ({counts.due} due now) · {counts.sent}{" "}
            sent
          </p>
          {qstashVerified ? (
            <p className="text-muted-foreground">
              Due requests go out automatically every hour.
            </p>
          ) : (
            <p className="text-muted-foreground">
              Background jobs aren&apos;t set up, so due requests only go out
              when you press the button below.{" "}
              <Link
                href="/admin/settings/background-jobs"
                className="underline underline-offset-2"
              >
                Set up QStash
              </Link>{" "}
              to send them automatically.
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={sendNow}
            disabled={sending || counts.due === 0 || !initial.enabled}
          >
            {sending ? "Sending…" : "Send due requests now"}
          </Button>
          {runMessage && <p className="text-muted-foreground">{runMessage}</p>}
        </div>
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
