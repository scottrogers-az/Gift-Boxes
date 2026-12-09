"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { revalidateStorefront, settingsTag } from "@/features/settings/server/settings-doc";
import { THEME_TAG, themeDocRef, themeDraftRef, toTheme } from "./theme";
import type { Theme } from "@/features/themes/types";

const MAX_THEME_BYTES = 600_000;

function validate(input: unknown): Theme | string {
  const size = JSON.stringify(input ?? null).length;
  if (size > MAX_THEME_BYTES) return "This theme is too large to save. Remove some sections or blocks.";
  return toTheme(input);
}

/** Stores the editor's working copy so the preview iframe can render it. */
export async function saveThemeDraft(input: unknown): Promise<ActionResult> {
  await requirePermission("online_store");
  const theme = validate(input);
  if (typeof theme === "string") return { ok: false, error: theme };
  try {
    await themeDraftRef().set({ ...theme, draftSavedAt: new Date().toISOString() });
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't update the preview.");
  }
}

export async function publishTheme(input: unknown): Promise<ActionResult<{ theme: Theme }>> {
  await requirePermission("online_store");
  const validated = validate(input);
  if (typeof validated === "string") return { ok: false, error: validated };
  const theme = { ...validated, updatedAt: new Date().toISOString() };
  try {
    await themeDocRef().set(theme);
    await themeDraftRef().delete();
    revalidateTag(THEME_TAG);
    revalidatePath("/", "layout");
    return { ok: true, theme };
  } catch (err) {
    return actionError(err);
  }
}

export async function discardThemeDraft(): Promise<ActionResult> {
  await requirePermission("online_store");
  try {
    await themeDraftRef().delete();
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't discard changes.");
  }
}

/** Called by Marketing after the client-side banner save so the announcement bar updates. */
export async function revalidateAnnouncementBanner(): Promise<void> {
  await requirePermission("marketing");
  revalidateStorefront(settingsTag("banner"));
}
