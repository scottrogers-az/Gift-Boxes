import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { DISPATCH_PATH, dispatchCampaign } from "@/features/email/server/sender";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** QStash: starts a campaign (now, or at its scheduled time). 503 while another dispatch holds the lease, so QStash retries. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, DISPATCH_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let body: { campaignId?: unknown; nonce?: unknown };
  try {
    body = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (typeof body.campaignId !== "string" || typeof body.nonce !== "string") {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const result = await dispatchCampaign(body.campaignId, "queue", body.nonce);
  return NextResponse.json(result, { status: result.outcome === "busy" ? 503 : 200 });
}
