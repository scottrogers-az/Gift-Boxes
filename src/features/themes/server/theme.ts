import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { canAccess, getStaffAccess } from "@/features/staff/server/access";
import { DEFAULT_THEME, THEME_ID } from "@/features/themes/defaults";
import { normalizeTheme } from "@/features/themes/normalize";
import { getSectionSchema } from "@/features/themes/sections";
import type { Theme } from "@/features/themes/types";

export const THEME_TAG = `theme:${THEME_ID}`;

export function themeDocRef() {
  return getAdminDb().collection("themes").doc(THEME_ID);
}

/** Unpublished editor changes; staff-only (rules deny all client access to `themes`). */
export function themeDraftRef() {
  return themeDocRef().collection("drafts").doc("current");
}

export function toTheme(raw: unknown): Theme {
  return normalizeTheme(raw, DEFAULT_THEME, getSectionSchema);
}

const getDefaultTheme = cache((): Theme => toTheme(DEFAULT_THEME));

const readPublished = unstable_cache(
  async (): Promise<Theme | null> => {
    const snap = await themeDocRef().get();
    return snap.exists ? toTheme(snap.data()) : null;
  },
  ["theme", THEME_ID],
  { tags: [THEME_TAG] },
);

/** The live theme; Bottle Store defaults from code until the first save, or without Firebase. */
export const getPublishedTheme = cache(async (): Promise<Theme> => {
  if (!isAdminConfigured()) return getDefaultTheme();
  try {
    return (await readPublished()) ?? getDefaultTheme();
  } catch (err) {
    console.warn("Failed to read theme, using defaults", err);
    return getDefaultTheme();
  }
});

export async function getDraftTheme(): Promise<Theme | null> {
  if (!isAdminConfigured()) return null;
  try {
    const snap = await themeDraftRef().get();
    return snap.exists ? toTheme(snap.data()) : null;
  } catch (err) {
    console.warn("Failed to read theme draft", err);
    return null;
  }
}

/**
 * The theme a storefront request renders. `?themePreview=draft` shows the editor's
 * unsaved draft, but only to staff with the Online Store permission.
 */
export const getStorefrontTheme = cache(async (previewRequested: boolean): Promise<{ theme: Theme; preview: boolean }> => {
  if (previewRequested && canAccess(await getStaffAccess(), "online_store")) {
    const draft = await getDraftTheme();
    return { theme: draft ?? (await getPublishedTheme()), preview: true };
  }
  return { theme: await getPublishedTheme(), preview: false };
});
