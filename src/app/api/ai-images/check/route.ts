import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { CHECK_PATH, JobNotFoundError, finishAiImageJob, scheduleJobCheck } from "@/features/ai-images/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const DONE = new Set(["completed", "failed", "rejected"]);

/** QStash: finishes an AI image job, re-checking later (with back-off) until it's done. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, CHECK_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let body: { jobId?: unknown; attempt?: unknown };
  try {
    body = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (typeof body.jobId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(body.jobId)) return NextResponse.json({ ok: true });
  const attempt = Number(body.attempt) || 0;
  try {
    const job = await finishAiImageJob(body.jobId);
    if (!DONE.has(job.status)) await scheduleJobCheck(body.jobId, attempt + 1);
  } catch (err) {
    if (err instanceof JobNotFoundError) return NextResponse.json({ ok: true });
    console.error("[ai-images] check failed", body.jobId, err);
    try {
      await scheduleJobCheck(body.jobId, attempt + 1);
    } catch {
      // Neither finished nor re-queued: a 5xx makes QStash retry this check.
      return NextResponse.json({ error: "Try again" }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
