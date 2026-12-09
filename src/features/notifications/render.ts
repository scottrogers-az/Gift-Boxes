import { interpolate, markdownToPlainText, renderMarkdown } from "@/features/content/markdown";
import type { NotificationTemplate } from "@/features/notifications/types";

export interface RenderedNotification {
  subject: string;
  html: string;
  text: string;
}

export function renderNotification(
  template: Pick<NotificationTemplate, "subject" | "body">,
  vars: Record<string, string>,
): RenderedNotification {
  const body = interpolate(template.body, vars);
  const content = renderMarkdown(body);
  return {
    subject: interpolate(template.subject, vars).replace(/[\r\n]+/g, " "),
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111;font-size:15px;line-height:1.6">${content}</div>`,
    text: markdownToPlainText(body),
  };
}
