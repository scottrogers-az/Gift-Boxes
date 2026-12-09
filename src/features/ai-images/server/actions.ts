"use server";

import { isAdminConfigured } from "@/lib/firebase/admin";
import { isStorageConfigured } from "@/lib/storage/server";
import { HiggsfieldError, estimateCost, isHiggsfieldConfigured } from "@/lib/higgsfield/client";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { AiBudgetError, JobNotFoundError, finishAiImageJob, type AiJob } from "@/features/ai-images/server/jobs";
import { prepareAiImage, startAiImageJob, type AiImageRequest } from "@/features/ai-images/server/start";

function describe(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof AiBudgetError || err instanceof HiggsfieldError || err instanceof JobNotFoundError) {
    return { ok: false, error: err.message };
  }
  return actionError(err, fallback);
}

/** `background`: with QStash, jobs finish (and land in Files) even after the dialog closes. */
export async function aiImageStatusAction(): Promise<ActionResult<{ configured: boolean; storage: boolean; background: boolean }>> {
  await requirePermission("marketing");
  const [storage, background] = await Promise.all([
    isStorageConfigured(),
    isAdminConfigured() ? isQStashVerified() : Promise.resolve(false),
  ]);
  return { ok: true, configured: isHiggsfieldConfigured(), storage, background };
}

export async function estimateAiImageAction(req: AiImageRequest): Promise<ActionResult<{ usd: number; note: string | null }>> {
  await requirePermission("marketing");
  if (!isHiggsfieldConfigured()) return { ok: false, error: "Add your Higgsfield API key to generate images." };
  const prepared = await prepareAiImage(req);
  if ("error" in prepared) return { ok: false, error: prepared.error };
  try {
    return { ok: true, usd: await estimateCost(prepared.preset.endpoint, prepared.input), note: prepared.referenceNote };
  } catch (err) {
    return describe(err, "Couldn't get a price from Higgsfield.");
  }
}

/** Storage must be set up because Higgsfield deletes its copy after 7 days. */
export async function generateAiImageAction(req: AiImageRequest, campaignId?: unknown): Promise<ActionResult<{ jobId: string }>> {
  const access = await requirePermission("marketing");
  if (!isHiggsfieldConfigured()) return { ok: false, error: "Add your Higgsfield API key to generate images." };
  if (!(await isStorageConfigured())) return { ok: false, error: "Set up Firebase Storage first: generated images are kept there." };
  const prepared = await prepareAiImage(req);
  if ("error" in prepared) return { ok: false, error: prepared.error };
  try {
    const { jobId, failed } = await startAiImageJob(prepared, {
      campaignId: typeof campaignId === "string" ? campaignId : null,
      createdBy: access.uid,
    });
    return failed ? { ok: false, error: failed } : { ok: true, jobId };
  } catch (err) {
    return describe(err, "Couldn't start the image generation.");
  }
}

export async function pollAiImageAction(jobId: unknown): Promise<ActionResult<{ job: AiJob }>> {
  await requirePermission("marketing");
  if (typeof jobId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(jobId)) return { ok: false, error: "Image job not found." };
  try {
    return { ok: true, job: await finishAiImageJob(jobId) };
  } catch (err) {
    return describe(err, "Couldn't check the image yet. Still trying…");
  }
}
