"use server";

import { requirePermission } from "@/features/staff/server/access";
import { revalidateStorefront } from "@/features/settings/server/settings-doc";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { normalizePage, ensurePagesSeeded, pagesCol, PAGES_TAG } from "@/features/content/server/pages";
import { toHandle } from "@/features/content/handles";

export interface PageInput {
  title: string;
  body: string;
  handle: string;
  published: boolean;
  seo: { title: string; description: string };
}

async function uniqueHandle(base: string, exceptId: string | null): Promise<string> {
  let handle = base;
  for (let n = 2; n < 100; n++) {
    const snap = await pagesCol().where("handle", "==", handle).limit(2).get();
    if (snap.docs.every((d) => d.id === exceptId)) return handle;
    handle = `${base}-${n}`;
  }
  return `${base}-${Date.now()}`;
}

export async function savePage(
  id: string | null,
  input: PageInput,
): Promise<ActionResult<{ id: string; handle: string }>> {
  await requirePermission("content");
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Title is required." };

  try {
    await ensurePagesSeeded();
    const ref = id ? pagesCol().doc(id) : pagesCol().doc();
    const existing = id ? await ref.get() : null;
    if (id && !existing?.exists) return { ok: false, error: "Page not found." };

    const handle = await uniqueHandle(toHandle(input.handle || title) || "page", ref.id);
    const now = new Date().toISOString();
    const previous = existing?.exists ? normalizePage(ref.id, existing.data()) : null;
    const page = normalizePage(ref.id, {
      title,
      body: input.body,
      handle,
      published: input.published,
      seo: input.seo,
    });
    await ref.set({
      title: page.title,
      body: page.body,
      handle: page.handle,
      published: page.published,
      seo: page.seo,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      publishedAt: page.published ? (previous?.publishedAt ?? now) : null,
    });
    revalidateStorefront(PAGES_TAG);
    return { ok: true, id: ref.id, handle };
  } catch (err) {
    return actionError(err);
  }
}

export async function deletePage(id: string): Promise<ActionResult> {
  await requirePermission("content");
  try {
    await ensurePagesSeeded();
    await pagesCol().doc(id).delete();
    revalidateStorefront(PAGES_TAG);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the page.");
  }
}
