"use client";

import { AdminCard } from "@/components/admin/admin-card";
import { Input } from "@/components/ui/input";
import { saveNotificationSender } from "@/features/settings/server/actions";
import { Field, FormMessage, useSettingsForm } from "@/features/settings/components/form-kit";

export function NotificationSenderForm({
  initial,
  emailConfigured,
}: {
  initial: { senderName: string; replyTo: string };
  emailConfigured: boolean;
}) {
  const form = useSettingsForm(initial, saveNotificationSender);
  const { value, update } = form;

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        title="Sender"
        description={
          emailConfigured
            ? "Emails are sent through Resend from the address in RESEND_FROM_EMAIL."
            : "Email sending is off: set RESEND_API_KEY and RESEND_FROM_EMAIL to send notifications. Templates can still be edited."
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sender name" hint="Shown as the 'From' name.">
            {(id) => <Input id={id} value={value.senderName} onChange={(e) => update({ senderName: e.target.value })} />}
          </Field>
          <Field label="Reply-to email" hint="Defaults to your store email.">
            {(id) => <Input id={id} type="email" value={value.replyTo} onChange={(e) => update({ replyTo: e.target.value })} />}
          </Field>
        </div>
      </AdminCard>
    </>
  );
}
