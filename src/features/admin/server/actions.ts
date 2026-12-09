"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { setupGuideRef } from "@/features/admin/server/home";

export async function setSetupGuideDismissedAction(dismissed: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  try {
    await setupGuideRef().set({ dismissed: dismissed === true, updatedAt: new Date().toISOString() }, { merge: true });
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}
