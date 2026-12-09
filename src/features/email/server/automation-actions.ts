"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { AUTOMATIONS, isAutomationType, normalizeAutomationSettings, type AutomationSettings } from "@/features/email/automations";
import { campaignIssues } from "@/features/email/review";
import { ensureAutomation, saveAutomationSettings } from "@/features/email/server/automations";
import { isQStashVerified } from "@/features/jobs/server/schedules";

/** Turning an automation on requires its email to pass the review checklist (and QStash when it's delayed). */
export async function saveAutomationAction(type: unknown, raw: unknown): Promise<ActionResult<{ settings: AutomationSettings }>> {
  const access = await requirePermission("marketing");
  if (!isAutomationType(type)) return { ok: false, error: "Unknown automation." };
  try {
    const next = normalizeAutomationSettings(type, raw);
    if (next.enabled) {
      const { campaign } = await ensureAutomation(type, access.uid);
      const issues = campaignIssues(campaign);
      if (issues.length > 0) return { ok: false, error: `Fix the email first: ${issues[0]}` };
      if (AUTOMATIONS[type].needsQStash(next) && !(await isQStashVerified())) {
        return { ok: false, error: "This automation needs QStash. Set it up in Settings → Background jobs." };
      }
    }
    const settings = await saveAutomationSettings(type, next);
    revalidatePath("/admin/marketing/automations");
    return { ok: true, settings };
  } catch (err) {
    return actionError(err, "Couldn't save the automation.");
  }
}
