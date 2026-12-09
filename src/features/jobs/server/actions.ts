"use server";

import { randomBytes } from "node:crypto";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getQStash, isQStashConfigured, publicAppUrl } from "@/lib/qstash/client";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import {
  LOCAL_URL_PROBLEM,
  PING_PATH,
  ensureQStashSchedules,
  getJobsStatus,
  jobsRef,
} from "@/features/jobs/server/schedules";
import type { JobsStatus } from "@/features/jobs/types";

export async function getJobsStatusAction(): Promise<ActionResult<{ status: JobsStatus }>> {
  await requirePermission("settings");
  try {
    return { ok: true, status: await getJobsStatus() };
  } catch (err) {
    return actionError(err, "Couldn't load the QStash status.");
  }
}

/**
 * Sends a signed message through QStash back to this deployment. The ping route marks QStash
 * verified when it arrives, which proves the token, both signing keys and the public URL.
 */
export async function testQStashAction(): Promise<ActionResult<{ sentAt: string }>> {
  await requirePermission("settings");
  const client = getQStash();
  if (!client || !isQStashConfigured()) {
    return { ok: false, error: "Add QSTASH_TOKEN, QSTASH_CURRENT_SIGNING_KEY and QSTASH_NEXT_SIGNING_KEY first." };
  }
  if (!isAdminConfigured()) return { ok: false, error: "Firebase Admin isn't configured." };
  const appUrl = await publicAppUrl();
  if (!appUrl) return { ok: false, error: LOCAL_URL_PROBLEM };

  const nonce = randomBytes(16).toString("hex");
  const sentAt = new Date().toISOString();
  try {
    // verifiedAt is kept: the panel compares it with sentAt, and a failed re-test mustn't stop the daily self-heal.
    await jobsRef().set({ ping: { nonce, sentAt } }, { merge: true });
    await client.publishJSON({ url: `${appUrl}${PING_PATH}`, body: { nonce }, retries: 0 });
    return { ok: true, sentAt };
  } catch (err) {
    return actionError(err, "QStash rejected the message. Check QSTASH_TOKEN (and QSTASH_URL if your account is regional).");
  }
}

export async function syncSchedulesAction(): Promise<ActionResult<{ status: JobsStatus }>> {
  await requirePermission("settings");
  try {
    return { ok: true, status: await ensureQStashSchedules() };
  } catch (err) {
    return actionError(err, "Couldn't sync the schedules.");
  }
}
