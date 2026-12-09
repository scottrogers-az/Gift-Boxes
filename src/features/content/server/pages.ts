import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_PAGES } from "@/config/store-defaults";
import { asRecord, bool, iso, nullableStr, str } from "@/features/settings/normalize";
import type { Page } from "@/features/content/types";

export const PAGES_TAG = "content:pages";

export function pagesCol() {
  return getAdminDb().collection("pages");
}

export function normalizePage(id: string, value: unknown): Page {
  const raw = asRecord(value);
  const seo = asRecord(raw.seo);
  return {
    id,
    handle: str(raw.handle, id, 100) || id,
    title: str(raw.title, "Untitled page", 200) || "Untitled page",
    body: str(raw.body, "", 100000),
    published: bool(raw.published, true),
    seo: { title: nullableStr(seo.title, 200), description: nullableStr(seo.description, 320) },
    publishedAt: iso(raw.publishedAt),
    createdAt: iso(raw.createdAt),
    updatedAt: iso(raw.updatedAt),
  };
}

// Set once the samples are written, so deleting every page doesn't bring them back.
function seedMarkerRef() {
  return getAdminDb().collection("appConfig").doc("pagesSeeded");
}

async function readAllPages(): Promise<{ pages: Page[]; seeded: boolean }> {
  const snap = await pagesCol().get();
  if (!snap.empty) return { pages: snap.docs.map((d) => normalizePage(d.id, d.data())), seeded: true };
  if ((await seedMarkerRef().get()).exists) return { pages: [], seeded: true };
  return { pages: DEFAULT_PAGES, seeded: false };
}

// Until the owner saves a page, the sample pages are served from code.
const readPagesCached = unstable_cache(readAllPages, ["content-pages"], { tags: [PAGES_TAG] });

const loadPages = cache(async (): Promise<{ pages: Page[]; seeded: boolean }> => {
  if (!isAdminConfigured()) return { pages: DEFAULT_PAGES, seeded: false };
  try {
    return await readPagesCached();
  } catch (err) {
    console.warn("Failed to read pages, using samples", err);
    return { pages: DEFAULT_PAGES, seeded: false };
  }
});

export async function listPages(): Promise<{ pages: Page[]; seeded: boolean }> {
  const result = await loadPages();
  return {
    ...result,
    pages: [...result.pages].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")),
  };
}

export async function getPageById(id: string): Promise<Page | null> {
  return (await loadPages()).pages.find((p) => p.id === id) ?? null;
}

/** Storefront lookup: only visible pages. */
export async function getPageByHandle(handle: string): Promise<Page | null> {
  const page = (await loadPages()).pages.find((p) => p.handle === handle);
  return page?.published ? page : null;
}

/** Writes the sample pages to Firestore before the first edit, so editing one keeps the rest. */
export async function ensurePagesSeeded(): Promise<void> {
  const [snap, marker] = await Promise.all([pagesCol().limit(1).get(), seedMarkerRef().get()]);
  if (!snap.empty || marker.exists) return;
  const now = new Date().toISOString();
  const batch = getAdminDb().batch();
  batch.set(seedMarkerRef(), { seededAt: now });
  for (const page of DEFAULT_PAGES) {
    const { id, ...data } = page;
    batch.set(pagesCol().doc(id), { ...data, createdAt: now, updatedAt: now, publishedAt: now });
  }
  await batch.commit();
}
