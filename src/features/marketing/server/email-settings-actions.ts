"use server";

import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { marketingEmailSettingsDoc } from "@/features/marketing/server/email-settings";
import { getSenderStatus } from "@/features/marketing/server/sender-status";
import { getResend } from "@/lib/resend/client";

/** Resend's open and click tracking for the sending domain (needs a full-access Resend key). */
export async function setEmailTrackingAction(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  const { open, click } = (input ?? {}) as { open?: unknown; click?: unknown };
  const resend = getResend();
  const status = await getSenderStatus();
  if (!resend || !status.tracking) return { ok: false, error: "Your Resend key can't change domain settings. Use the Resend dashboard." };
  const { error } = await resend.domains.update({ id: status.tracking.domainId, openTracking: open === true, clickTracking: click === true });
  return error ? { ok: false, error: `Resend: ${error.message}` } : { ok: true };
}

export async function saveMarketingEmailSettings(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  try {
    await marketingEmailSettingsDoc.save(input);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}
