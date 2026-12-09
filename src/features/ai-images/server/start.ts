import "server-only";

import { estimateCost } from "@/lib/higgsfield/client";
import { publicAppUrl } from "@/lib/qstash/client";
import { getProductByHandle } from "@/features/products/server/storefront";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import {
  AI_ASPECT_RATIOS,
  findPreset,
  presetInput,
  type AiAspectRatio,
  type AiPreset,
} from "@/features/ai-images/presets";
import {
  jobsCol,
  reserveSpendForJob,
  scheduleJobCheck,
  submitJob,
} from "@/features/ai-images/server/jobs";

export interface AiImageRequest {
  preset: string;
  prompt: string;
  productHandle?: string;
  aspectRatio: string;
  count?: number;
}

export interface PreparedAiImage {
  preset: AiPreset;
  prompt: string;
  input: Record<string, unknown>;
  referenceNote: string | null;
}

// Higgsfield downloads reference images itself, so they need public https URLs.
export async function prepareAiImage(
  req: AiImageRequest
): Promise<PreparedAiImage | { error: string }> {
  const preset = findPreset(req.preset);
  if (!preset) return { error: "Choose an image type." };
  const prompt =
    typeof req.prompt === "string" ? req.prompt.trim().slice(0, 4000) : "";
  if (prompt.length < 3) return { error: "Describe the image you want." };
  const aspectRatio = (
    AI_ASPECT_RATIOS.some((a) => a.value === req.aspectRatio)
      ? req.aspectRatio
      : "16:9"
  ) as AiAspectRatio;
  const refs: string[] = [];
  let referenceNote: string | null = null;
  if (preset.usesProduct && req.productHandle) {
    const product = await getProductByHandle(req.productHandle);
    const src = product?.media[0]?.src;
    if (src?.startsWith("https://")) refs.push(src);
    else if (src?.startsWith("/")) {
      const appUrl = await publicAppUrl();
      if (appUrl) refs.push(`${appUrl}${src}`);
      else
        referenceNote =
          "The product photo can only be sent to Higgsfield from your live store, so this one uses the prompt alone.";
    }
  }
  return {
    preset,
    prompt,
    input: presetInput(
      preset,
      prompt,
      aspectRatio,
      Number(req.count) || 1,
      refs
    ),
    referenceNote,
  };
}

/**
 * Starts a generation on the store's own Higgsfield account. The cost is estimated and reserved
 * against the monthly budget in the same transaction that records the job, before Higgsfield
 * hears about it, so an uncertain submit (timeout, 5xx) is retried under the same idempotency
 * key rather than lost. Throws AiBudgetError / HiggsfieldError for the caller to show.
 */
export async function startAiImageJob(
  prepared: PreparedAiImage,
  options: { campaignId: string | null; createdBy: string | null }
): Promise<{ jobId: string; failed: string | null }> {
  const usd = await estimateCost(prepared.preset.endpoint, prepared.input);
  const background = await isQStashVerified();
  const ref = jobsCol().doc();
  await reserveSpendForJob(usd, ref, {
    status: "submitting",
    preset: prepared.preset.id,
    prompt: prepared.prompt,
    endpoint: prepared.preset.endpoint,
    input: prepared.input,
    requestId: null,
    outputs: [],
    error: null,
    campaignId: options.campaignId ? options.campaignId.slice(0, 64) : null,
    createdBy: options.createdBy,
    createdAt: new Date().toISOString(),
  });
  const job = await submitJob(ref.id);
  if (job.status === "failed")
    return {
      jobId: ref.id,
      failed: job.error ?? "Higgsfield rejected the request.",
    };
  // Polling still finishes the job if the background check can't be queued.
  if (background)
    await scheduleJobCheck(ref.id, 0).catch((err) =>
      console.warn("[ai-images] couldn't schedule a check", err)
    );
  return { jobId: ref.id, failed: null };
}
