import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { PING_PATH, ensureQStashSchedules, jobsRef } from "@/features/jobs/server/schedules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Receives the "Test QStash" message: consumes the nonce, registers the schedules, then marks
 * QStash verified, so the settings page sees the schedules once it sees the verification.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, PING_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let nonce: unknown;
  try {
    nonce = (JSON.parse(rawBody) as { nonce?: unknown }).nonce;
  } catch {
    nonce = null;
  }
  const accepted = await jobsRef().firestore.runTransaction(async (tx) => {
    const snap = await tx.get(jobsRef());
    if (typeof nonce !== "string" || snap.get("ping.nonce") !== nonce) return false;
    tx.set(jobsRef(), { ping: { nonce: FieldValue.delete() } }, { merge: true });
    return true;
  });
  // A stale or replayed ping is acknowledged so QStash doesn't retry it.
  if (!accepted) return NextResponse.json({ ok: true, verified: false });
  await ensureQStashSchedules();
  await jobsRef().set({ verifiedAt: new Date().toISOString() }, { merge: true });
  return NextResponse.json({ ok: true, verified: true });
}
