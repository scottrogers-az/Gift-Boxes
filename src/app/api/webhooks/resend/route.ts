import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyStandardWebhook } from "@/lib/webhooks/standard-webhooks";
import { recordEmailEvent } from "@/features/email/server/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resend webhook (Svix-signed with RESEND_WEBHOOK_SECRET): delivery, opens, clicks, bounces and
 * complaints for campaign emails. Without the secret the route 404s and reports show sends only.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const rawBody = await request.text();
  const valid =
    secret &&
    isAdminConfigured() &&
    verifyStandardWebhook(
      secret,
      {
        id: request.headers.get("svix-id"),
        timestamp: request.headers.get("svix-timestamp"),
        signature: request.headers.get("svix-signature"),
      },
      rawBody,
    );
  if (!valid) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const event = JSON.parse(rawBody) as { type?: string; data?: Parameters<typeof recordEmailEvent>[1] };
    if (typeof event.type === "string" && event.data) await recordEmailEvent(event.type, event.data);
  } catch (err) {
    console.error("[resend webhook] failed", err);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
