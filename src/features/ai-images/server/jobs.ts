import "server-only";

import { randomUUID } from "node:crypto";
import { getAdminDb } from "@/lib/firebase/admin";
import { uploadFromServer } from "@/lib/storage/server";
import { HiggsfieldError, deleteGeneration, getGeneration, submitGeneration } from "@/lib/higgsfield/client";
import { getQStash, isQStashConfigured, publicAppUrl } from "@/lib/qstash/client";
import { filesCol } from "@/features/content/server/files";
import { getMarketingEmailSettings } from "@/features/marketing/server/email-settings";

export const CHECK_PATH = "/api/ai-images/check";
const CHECK_DELAY_S = 15;
const MAX_CHECKS = 120;
const OUTPUT_WIDTH = 1200;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const STALE_FINISHING_MS = 5 * 60 * 1000;

export type AiJobStatus = "submitting" | "pending" | "finishing" | "completed" | "failed" | "rejected";

export interface AiJobOutput {
  src: string;
  storagePath: string;
}

export interface AiJob {
  id: string;
  status: AiJobStatus;
  outputs: AiJobOutput[];
  error: string | null;
}

export function jobsCol() {
  return getAdminDb().collection("aiImageJobs");
}

function spendRef() {
  return getAdminDb().collection("appConfig").doc("aiImages");
}

function month(): string {
  return new Date().toISOString().slice(0, 7);
}

export class AiBudgetError extends Error {}

/**
 * Reserves `usd` against this month's budget (Settings → Marketing email) and creates the job in
 * the same transaction, so a reservation never exists without its job. The job records the month
 * it was charged to (`spendMonth`) for refunds. Throws when it would go over, before anything is
 * sent to Higgsfield.
 */
export async function reserveSpendForJob(usd: number, jobRef: FirebaseFirestore.DocumentReference, job: Record<string, unknown>): Promise<void> {
  await reserveAiSpend(usd, (tx, spendMonth) => tx.create(jobRef, { ...job, usd, spendMonth }));
}

/**
 * Reserves `usd` of this month's AI budget (images and the Email Wizard's writing share it) and runs
 * `within` in the same transaction, so a reservation never exists without the record it pays for.
 * Throws AiBudgetError when it would go over. Returns the month it was charged to.
 */
export async function reserveAiSpend(
  usd: number,
  within?: (tx: FirebaseFirestore.Transaction, spendMonth: string) => void,
): Promise<string> {
  const { aiMonthlyBudgetUsd } = await getMarketingEmailSettings();
  const current = month();
  await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(spendRef());
    const spent = snap.get("month") === current ? Number(snap.get("spentUsd")) || 0 : 0;
    if (spent + usd > aiMonthlyBudgetUsd) {
      throw new AiBudgetError(
        `This would go over the monthly AI budget ($${spent.toFixed(2)} of $${aiMonthlyBudgetUsd.toFixed(2)} used). Staff with the Settings permission can raise it in Settings → Marketing email.`,
      );
    }
    tx.set(spendRef(), { month: current, spentUsd: spent + usd });
    within?.(tx, current);
  });
  return current;
}

/** Replaces a reservation with what was actually charged, if it's still the same month. */
export async function settleAiSpend(spendMonth: string, reservedUsd: number, actualUsd: number): Promise<void> {
  const delta = actualUsd - reservedUsd;
  if (delta === 0 || spendMonth !== month()) return;
  await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(spendRef());
    if (snap.get("month") !== spendMonth) return;
    tx.update(spendRef(), { spentUsd: Math.max(0, (Number(snap.get("spentUsd")) || 0) + delta) });
  });
}

export async function monthSpend(): Promise<number> {
  const snap = await spendRef().get();
  return snap.get("month") === month() ? Number(snap.get("spentUsd")) || 0 : 0;
}

function jobFromData(id: string, d: FirebaseFirestore.DocumentData | undefined): AiJob {
  return {
    id,
    status: (d?.status as AiJobStatus) ?? "pending",
    outputs: Array.isArray(d?.outputs) ? d.outputs : [],
    error: typeof d?.error === "string" ? d.error : null,
  };
}

/** A definite rejection from Higgsfield (bad request, auth); timeouts, 429 and 5xx are uncertain. */
function isDefiniteRejection(err: unknown): boolean {
  return err instanceof HiggsfieldError && err.status !== null && err.status >= 400 && err.status < 500 && err.status !== 429;
}

/**
 * Ends a job that was never charged: marks it and returns its reservation, once and in the same
 * transaction. Only a reservation from the current month is returned (an earlier month's budget
 * has already reset, so refunding it would let this month go over).
 */
async function failUncharged(jobId: string, from: AiJobStatus[], status: "failed" | "rejected", error: string): Promise<void> {
  const ref = jobsCol().doc(jobId);
  await getAdminDb().runTransaction(async (tx) => {
    const [snap, spend] = await Promise.all([tx.get(ref), tx.get(spendRef())]);
    if (!from.includes(snap.get("status"))) return;
    tx.update(ref, { status, error, finishedAt: new Date().toISOString() });
    const usd = Number(snap.get("usd")) || 0;
    const charged = snap.get("spendMonth") ?? String(snap.get("createdAt") ?? "").slice(0, 7);
    if (usd > 0 && charged === month() && spend.get("month") === month()) {
      tx.update(spendRef(), { spentUsd: Math.max(0, (Number(spend.get("spentUsd")) || 0) - usd) });
    }
  });
}

/**
 * Submits (or re-submits) a job's generation under its fixed idempotency key, so a retry after a
 * lost response can't start, or charge for, a second one. Only a definite rejection refunds.
 */
export async function submitJob(jobId: string): Promise<AiJob> {
  const ref = jobsCol().doc(jobId);
  const snap = await ref.get();
  if (snap.get("status") !== "submitting") return jobFromData(jobId, snap.data());
  try {
    const request = await submitGeneration(snap.get("endpoint"), snap.get("input"), `ai-${jobId}`);
    if (!request.requestId) throw new HiggsfieldError("Higgsfield didn't return a request id.", null);
    await ref.update({ status: "pending", requestId: request.requestId, error: null });
  } catch (err) {
    if (isDefiniteRejection(err)) await failUncharged(jobId, ["submitting"], "failed", (err as Error).message);
    else await ref.update({ error: "Waiting for Higgsfield to confirm the request…" });
  }
  return jobFromData(jobId, (await ref.get()).data());
}

/**
 * Higgsfield's result URLs are fetched with guards: https only, no redirects, no local or
 * private hosts, and a size cap, so a bad status response can't point the server elsewhere.
 */
const SNIFF: { mime: string; ext: string; magic: number[] }[] = [
  { mime: "image/jpeg", ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/webp", ext: "webp", magic: [0x52, 0x49, 0x46, 0x46] },
];

/**
 * Resizes to an email-friendly JPEG. sharp is loaded on first use (a native module): if a deployment
 * is missing its binary, the original image is kept rather than failing the job, and nothing else
 * that imports this file breaks.
 */
async function toEmailImage(data: Buffer): Promise<{ data: Buffer; mime: string; ext: string }> {
  try {
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp(data, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: OUTPUT_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return { data: jpeg, mime: "image/jpeg", ext: "jpg" };
  } catch (err) {
    const type = SNIFF.find((t) => t.magic.every((b, i) => data[i] === b));
    if (!type) throw new Error("Couldn't process the generated image.");
    console.warn("[ai-images] resizing unavailable, keeping the original image", err);
    return { data, mime: type.mime, ext: type.ext };
  }
}

async function downloadImage(url: string): Promise<Buffer> {
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  if (
    u.protocol !== "https:" ||
    host === "localhost" ||
    host.endsWith(".internal") ||
    host.endsWith(".local") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error("Higgsfield returned an image address that isn't allowed.");
  }
  const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!res.ok || !res.body) throw new Error("Couldn't download the image from Higgsfield.");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) throw new Error("The generated image is too large.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("The generated image is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Brings a job up to date with Higgsfield. When the images are ready they're downloaded, resized to
 * 1200px JPEGs (light enough for email), stored in Firebase Storage under ai/{jobId}/ with stable
 * download tokens and added to Content → Files under stable ids; Higgsfield's copy, which it
 * deletes after 7 days anyway, is then removed. A "finishing" claim stops two callers (the dialog's
 * poll and the QStash check) doing the work at once; a claim older than five minutes (a killed
 * function) is taken over.
 */
export async function finishAiImageJob(jobId: string): Promise<AiJob> {
  const ref = jobsCol().doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) throw new JobNotFoundError();
  if (snap.get("status") === "submitting") return submitJob(jobId);
  const job = jobFromData(jobId, snap.data());
  const staleClaim = job.status === "finishing" && Date.now() - (Number(snap.get("finishingAt")) || 0) > STALE_FINISHING_MS;
  if (job.status !== "pending" && !staleClaim) return job;

  const requestId = snap.get("requestId") as string;
  const remote = await getGeneration(requestId);
  if (remote.status === "failed" || remote.status === "nsfw" || remote.status === "canceled") {
    await failUncharged(
      jobId,
      ["pending", "finishing"],
      remote.status === "nsfw" ? "rejected" : "failed",
      remote.status === "nsfw" ? "Higgsfield's content filter rejected this image. Try a different prompt." : (remote.error ?? "The generation failed."),
    );
    return jobFromData(jobId, (await ref.get()).data());
  }
  if (remote.status !== "completed") return job;
  if (remote.images.length === 0) {
    // Completed means charged, so nothing is refunded.
    await ref.update({ status: "failed", error: "Higgsfield finished but returned no usable image." });
    return { ...job, status: "failed", error: "Higgsfield finished but returned no usable image." };
  }

  const tokens = await getAdminDb().runTransaction(async (tx) => {
    const current = await tx.get(ref);
    const status = current.get("status");
    const stale = status === "finishing" && Date.now() - (Number(current.get("finishingAt")) || 0) > STALE_FINISHING_MS;
    if (status !== "pending" && !stale) return null;
    const existing = current.get("outputTokens") as string[] | undefined;
    const outputTokens = existing?.length === remote.images.length ? existing : remote.images.map(() => randomUUID());
    tx.update(ref, { status: "finishing", finishingAt: Date.now(), outputTokens });
    return outputTokens;
  });
  if (!tokens) return jobFromData(jobId, (await ref.get()).data());

  try {
    const outputs: (AiJobOutput & { size: number; mime: string; ext: string })[] = [];
    for (const [i, url] of remote.images.entries()) {
      const image = await toEmailImage(await downloadImage(url));
      const storagePath = `ai/${jobId}/${i + 1}.${image.ext}`;
      const src = await uploadFromServer(storagePath, image.data, image.mime, tokens[i]);
      outputs.push({ src, storagePath, size: image.data.length, mime: image.mime, ext: image.ext });
    }
    const batch = getAdminDb().batch();
    const prompt = String(snap.get("prompt") ?? "").slice(0, 200);
    outputs.forEach((o, i) =>
      batch.set(filesCol().doc(`ai-${jobId}-${i + 1}`), {
        src: o.src,
        alt: prompt,
        filename: `ai-${jobId}-${i + 1}.${o.ext}`,
        mimeType: o.mime,
        size: o.size,
        storagePath: o.storagePath,
        createdAt: new Date().toISOString(),
      }),
    );
    const stored = outputs.map(({ src, storagePath }) => ({ src, storagePath }));
    batch.update(ref, { status: "completed", outputs: stored, finishedAt: new Date().toISOString(), error: null });
    await batch.commit();
    await deleteGeneration(requestId);
    return { ...job, status: "completed", outputs: stored };
  } catch (err) {
    // Higgsfield keeps the images for 7 days, so a later check stores them (same paths and tokens).
    await ref.update({ status: "pending", finishingAt: 0 });
    throw err;
  }
}

export class JobNotFoundError extends Error {
  constructor() {
    super("Image job not found.");
  }
}

/**
 * With QStash, a delayed check finishes the job even if nobody keeps the dialog open. Throws when
 * the next check can't be queued, so the check route answers 5xx and QStash retries the current one.
 */
export async function scheduleJobCheck(jobId: string, attempt: number): Promise<void> {
  if (attempt >= MAX_CHECKS || !isQStashConfigured()) return;
  const client = getQStash();
  const appUrl = await publicAppUrl();
  if (!client || !appUrl) throw new Error("QStash isn't reachable.");
  await client.publishJSON({
    url: `${appUrl}${CHECK_PATH}`,
    body: { jobId, attempt },
    delay: Math.min(300, CHECK_DELAY_S * (1 + Math.floor(attempt / 10))),
    retries: 3,
    deduplicationId: `ai-check-${jobId}-${attempt}`,
  });
}
