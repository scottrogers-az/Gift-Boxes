import "server-only";

import { getResend, getResendFrom } from "./client";
import { escapeHtml } from "./escape-html";

interface SendWelcomeEmailInput {
  to: string;
  displayName: string;
}

export async function sendWelcomeEmailViaResend({
  to,
  displayName,
}: SendWelcomeEmailInput): Promise<
  { sent: true; id: string } | { sent: false; reason: string }
> {
  const resend = getResend();
  const from = getResendFrom();

  if (!resend || !from) {
    return { sent: false, reason: "Resend is not configured" };
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  const accountUrl = appUrl ? `${appUrl}/account` : "/account";

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #111;">
      <h1 style="font-size: 24px; margin: 0 0 16px;">Welcome, ${escapeHtml(displayName)}!</h1>
      <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px;">
        Thanks for creating an account. We're excited to have you.
      </p>
      <p style="font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        You can head to your account any time to manage your details and orders.
      </p>
      <p style="margin: 0 0 24px;">
        <a href="${accountUrl}" style="display: inline-block; background: #111; color: #fff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">Go to your account</a>
      </p>
      <p style="font-size: 13px; color: #666; margin: 32px 0 0;">
        If you didn't create this account, you can safely ignore this email.
      </p>
    </div>
  `;

  const { data, error } = await resend.emails.send({
    from,
    to,
    subject: "Welcome to our store",
    html,
  });

  if (error) {
    return { sent: false, reason: error.message };
  }

  return { sent: true, id: data?.id ?? "" };
}
