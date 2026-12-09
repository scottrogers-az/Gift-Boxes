import "server-only";

import { getResend, getResendFrom } from "@/lib/resend/client";
import { getNotificationSettings, getStoreSettings } from "@/features/settings/server/loaders";
import { storeTemplateVars } from "@/features/settings/template-vars";
import { renderNotification } from "@/features/notifications/render";
import type { NotificationTemplate, NotificationTemplateId } from "@/features/notifications/types";

export type SendResult = { sent: true; id: string } | { sent: false; reason: string };

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

function fromAddress(senderName: string, configured: string): string {
  const address = /<([^>]+)>/.exec(configured)?.[1] ?? configured;
  const name = senderName.replace(/[<>"\r\n]/g, "").trim();
  return name ? `${name} <${address}>` : configured;
}

/** The store's From and Reply-To (Settings → Notifications), shared with marketing email. Null when Resend isn't set up. */
export async function getSenderIdentity(): Promise<{ from: string; replyTo: string | undefined } | null> {
  const configured = getResendFrom();
  if (!getResend() || !configured) return null;
  const [settings, store] = await Promise.all([getNotificationSettings(), getStoreSettings()]);
  return {
    from: fromAddress(settings.senderName || store.name, configured),
    replyTo: settings.replyTo || store.contactEmail || undefined,
  };
}

/**
 * Sends a store notification. Disabled templates and an unconfigured Resend are no-ops,
 * so callers (order handling, signup) never fail because email isn't set up.
 */
export async function sendNotification({
  id,
  to,
  vars = {},
  template: override,
  force = false,
  headers,
  idempotencyKey,
}: {
  id: NotificationTemplateId;
  to: string;
  vars?: Record<string, string>;
  /** Render this draft instead of the saved template (used by "Send test"). */
  template?: Pick<NotificationTemplate, "subject" | "body">;
  force?: boolean;
  headers?: Record<string, string>;
  /** Resend idempotency key, so a retried send can't email twice. */
  idempotencyKey?: string;
}): Promise<SendResult> {
  const resend = getResend();
  const sender = await getSenderIdentity();
  if (!resend || !sender) return { sent: false, reason: "Resend is not configured" };

  const [settings, store] = await Promise.all([getNotificationSettings(), getStoreSettings()]);
  const saved = settings.templates[id];
  if (!saved.enabled && !force) return { sent: false, reason: "Notification is turned off" };

  const rendered = renderNotification(override ?? saved, { ...storeTemplateVars(store), ...vars });
  const { data, error } = await resend.emails.send(
    {
      from: sender.from,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
      ...(headers ? { headers } : {}),
    },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
  if (error) return { sent: false, reason: error.message };
  return { sent: true, id: data?.id ?? "" };
}
