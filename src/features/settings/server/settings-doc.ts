import "server-only";

import { cache } from "react";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";

export function settingsTag(docId: string): string {
  return `settings:${docId}`;
}

/** Purges cached settings plus every rendered page, so the storefront reflects a save at once. */
export function revalidateStorefront(...tags: string[]): void {
  for (const tag of tags) revalidateTag(tag);
  revalidatePath("/", "layout");
}

/**
 * A `settings/{docId}` document read through the Next data cache (tagged, so saves
 * invalidate it) and React `cache` (one read per request). Read failures fall back to
 * defaults without being cached, so a transient Firestore error isn't remembered.
 */
export function defineSettingsDoc<T extends object>(
  docId: string,
  defaults: T,
  normalize: (raw: unknown) => T,
) {
  const tag = settingsTag(docId);
  const ref = () => getAdminDb().collection("settings").doc(docId);

  const readCached = unstable_cache(
    async (): Promise<T> => {
      const snap = await ref().get();
      return snap.exists ? normalize(snap.data()) : defaults;
    },
    ["settings-doc", docId],
    { tags: [tag] },
  );

  const load = cache(async (): Promise<T> => {
    if (!isAdminConfigured()) return defaults;
    try {
      return await readCached();
    } catch (err) {
      console.warn(`Failed to read settings/${docId}, using defaults`, err);
      return defaults;
    }
  });

  async function save(input: unknown): Promise<T> {
    const value = normalize({ ...(input as object), updatedAt: new Date().toISOString() });
    await ref().set(value);
    revalidateStorefront(tag);
    return value;
  }

  return { docId, tag, defaults, load, save };
}
