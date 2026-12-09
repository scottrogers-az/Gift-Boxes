import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getQStash, publicAppUrl, verifyQStashRequest } from "@/lib/qstash/client";
import { runSupplierSync } from "@/features/fulfillment/server/sync";
import { jobsRef } from "@/features/jobs/server/schedules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const PATH = "/api/suppliers/sync";
// Leaves headroom under maxDuration for the response.
const BUDGET_MS = 240_000;
const MAX_CONTINUATIONS_PER_DAY = 10;

/**
 * A run that stopped on its time budget queues one follow-up, so a large catalogue isn't limited
 * to one run a day. Capped per day; a failed publish just leaves the rest for tomorrow.
 */
async function queueContinuation(): Promise<void> {
  const client = getQStash();
  const appUrl = await publicAppUrl();
  if (!client || !appUrl) return;
  const day = new Date().toISOString().slice(0, 10);
  try {
    const n = await jobsRef().firestore.runTransaction(async (tx) => {
      const snap = await tx.get(jobsRef());
      const prev = snap.get("supplierSyncContinuations") as { day?: string; count?: number } | undefined;
      const count = prev?.day === day ? (prev.count ?? 0) : 0;
      if (count >= MAX_CONTINUATIONS_PER_DAY) return null;
      tx.set(jobsRef(), { supplierSyncContinuations: { day, count: count + 1 } }, { merge: true });
      return count + 1;
    });
    if (n === null) return;
    await client.publishJSON({
      url: `${appUrl}${PATH}`,
      body: { productsOnly: true },
      delay: 30,
      retries: 1,
      deduplicationId: `supplier-sync-${day}-${n}`,
    });
  } catch (err) {
    console.warn("[suppliers] couldn't queue a continuation", err);
  }
}

/** Called by the store's QStash schedule (daily) and by its own continuations. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let productsOnly = false;
  try {
    productsOnly = rawBody ? (JSON.parse(rawBody) as { productsOnly?: unknown }).productsOnly === true : false;
  } catch {
    productsOnly = false;
  }
  const summary = await runSupplierSync(Date.now() + BUDGET_MS, { productsOnly });
  if (summary.stoppedEarly) await queueContinuation();
  return NextResponse.json(summary);
}
