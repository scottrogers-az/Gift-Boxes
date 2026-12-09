import "server-only";

import { getResend, getResendFrom } from "@/lib/resend/client";
import { escapeHtml } from "@/lib/resend/escape-html";

export function buildInviteLink(email: string, token: string): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${appUrl}/signup?${new URLSearchParams({ email, invite: token })}`;
}

export async function sendInviteEmail(args: {
  to: string;
  link: string;
  storeName: string;
}): Promise<boolean> {
  const resend = getResend();
  const from = getResendFrom();
  if (!resend || !from) return false;

  const store = escapeHtml(args.storeName);
  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #111;">
      <h1 style="font-size: 22px; margin: 0 0 16px;">You've been invited to ${store}</h1>
      <p style="font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        You've been added as staff. Create your account with this email address to get started.
      </p>
      <p style="margin: 0 0 24px;">
        <a href="${escapeHtml(args.link)}" style="display: inline-block; background: #111; color: #fff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">Accept invitation</a>
      </p>
      <p style="font-size: 13px; color: #666; margin: 32px 0 0;">This invitation expires in 7 days.</p>
    </div>
  `;

  try {
    const { error } = await resend.emails.send({
      from,
      to: args.to,
      subject: `You've been invited to ${args.storeName}`,
      html,
    });
    if (error) console.warn("Invite email failed", error.message);
    return !error;
  } catch (err) {
    console.warn("Invite email failed", err);
    return false;
  }
}
