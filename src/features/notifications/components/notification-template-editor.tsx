"use client";

import { useState, useTransition } from "react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminLayoutColumns } from "@/components/admin/admin-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveNotificationTemplate, sendTestNotification } from "@/features/settings/server/actions";
import { Field, FormMessage, ToggleRow, useSettingsForm } from "@/features/settings/components/form-kit";
import { renderNotification } from "@/features/notifications/render";
import { DEFAULT_NOTIFICATION_TEMPLATES } from "@/features/notifications/templates";
import type { NotificationTemplate, NotificationTemplateId } from "@/features/notifications/types";

export function NotificationTemplateEditor({
  id,
  initial,
  variables,
  previewVars,
  emailConfigured,
}: {
  id: NotificationTemplateId;
  initial: NotificationTemplate;
  variables: string[];
  previewVars: Record<string, string>;
  emailConfigured: boolean;
}) {
  const form = useSettingsForm(initial, (value) => saveNotificationTemplate(id, value));
  const { value, update } = form;
  const [testMessage, setTestMessage] = useState("");
  const [sending, startSending] = useTransition();
  const preview = renderNotification(value, previewVars);

  function sendTest() {
    setTestMessage("");
    startSending(async () => {
      const result = await sendTestNotification(id, value);
      setTestMessage(result.ok ? result.message : result.error);
    });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />
      <AdminLayoutColumns
        main={
          <>
            <AdminCard title="Email">
              <div className="space-y-4">
                <Field label="Email subject">
                  {(fieldId) => <Input id={fieldId} value={value.subject} onChange={(e) => update({ subject: e.target.value })} />}
                </Field>
                <Field label="Email body (Markdown)" hint="Supports headings (##), **bold**, *italic*, lists and [links](https://…).">
                  {(fieldId) => (
                    <Textarea
                      id={fieldId}
                      value={value.body}
                      onChange={(e) => update({ body: e.target.value })}
                      className="min-h-64 font-mono text-[13px]"
                    />
                  )}
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => {
                      const { subject, body } = DEFAULT_NOTIFICATION_TEMPLATES[id];
                      update({ subject, body });
                    }}
                  >
                    Revert to default
                  </Button>
                </div>
              </div>
            </AdminCard>
            <AdminCard title="Preview" description="Rendered with sample order and customer details.">
              <p className="mb-3 text-sm">
                <span className="text-muted-foreground">Subject: </span>
                <span className="font-medium">{preview.subject}</span>
              </p>
              <div
                className="prose prose-sm max-w-none rounded-lg border bg-white p-4 text-neutral-900 prose-headings:text-neutral-900 prose-a:text-neutral-900"
                dangerouslySetInnerHTML={{ __html: preview.html }}
              />
            </AdminCard>
          </>
        }
        aside={
          <>
            <AdminCard title="Status">
              <ToggleRow
                label="Send this notification"
                checked={value.enabled}
                onChange={(enabled) => update({ enabled })}
              />
            </AdminCard>
            <AdminCard title="Send test" description="Sends the current draft to your account email.">
              <Button type="button" variant="outline" size="sm" onClick={sendTest} disabled={sending || !emailConfigured}>
                {sending ? "Sending…" : "Send test email"}
              </Button>
              {!emailConfigured && (
                <p className="mt-2 text-xs text-muted-foreground">Set RESEND_API_KEY and RESEND_FROM_EMAIL to send email.</p>
              )}
              {testMessage && <p className="mt-2 text-xs">{testMessage}</p>}
            </AdminCard>
            <AdminCard title="Variables" description="Insert these anywhere in the subject or body.">
              <ul className="space-y-1 font-mono text-xs">
                {variables.map((v) => (
                  <li key={v}>{`{{${v}}}`}</li>
                ))}
              </ul>
            </AdminCard>
          </>
        }
      />
    </>
  );
}
