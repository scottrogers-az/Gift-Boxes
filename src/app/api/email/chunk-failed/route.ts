import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { CHUNK_FAILED_PATH, failChunk } from "@/features/email/server/sender";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** QStash failure callback: a chunk ran out of retries, so its recipients are marked failed. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, CHUNK_FAILED_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let source: { campaignId?: unknown; chunk?: unknown };
  try {
    const payload = JSON.parse(rawBody) as { sourceBody?: string };
    source = JSON.parse(Buffer.from(payload.sourceBody ?? "", "base64").toString("utf8"));
  } catch (err) {
    console.error("[email] couldn't read the failure callback", err);
    return NextResponse.json({ ok: true });
  }
  if (typeof source.campaignId !== "string" || typeof source.chunk !== "number") return NextResponse.json({ ok: true });
  try {
    await failChunk(source.campaignId, source.chunk, "Sending failed after several retries.");
  } catch (err) {
    // A 5xx makes QStash retry the callback, so the chunk is still counted and the campaign can finish.
    console.error("[email] failure callback couldn't record the chunk", err);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
