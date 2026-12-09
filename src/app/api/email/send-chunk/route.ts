import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { CHUNK_PATH, RetryableSendError, failChunk, sendCampaignChunk } from "@/features/email/server/sender";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** QStash (flow-controlled): sends one chunk of up to 100 recipients. A 5xx makes QStash retry. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, CHUNK_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { campaignId, chunk } = JSON.parse(rawBody || "{}") as { campaignId?: unknown; chunk?: unknown };
  if (typeof campaignId !== "string" || typeof chunk !== "number") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    await sendCampaignChunk(campaignId, chunk);
  } catch (err) {
    if (err instanceof RetryableSendError) return NextResponse.json({ error: err.message }, { status: 503 });
    console.error("[email] chunk failed", campaignId, chunk, err);
    await failChunk(campaignId, chunk, err instanceof Error ? err.message : "Send failed");
  }
  return NextResponse.json({ ok: true });
}
