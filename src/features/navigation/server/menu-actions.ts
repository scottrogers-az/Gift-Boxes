"use server";

import { requirePermission } from "@/features/staff/server/access";
import { revalidateStorefront } from "@/features/settings/server/settings-doc";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { toHandle } from "@/features/content/handles";
import { normalizeMenu } from "@/features/navigation/normalize";
import { DEFAULT_MENU_HANDLES, MENUS_TAG, menusCol } from "@/features/navigation/server/menus";
import type { MenuItem } from "@/features/navigation/types";

export async function saveMenu(
  originalHandle: string | null,
  input: { title: string; handle: string; items: MenuItem[] },
): Promise<ActionResult<{ handle: string }>> {
  await requirePermission("content");
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Menu name is required." };

  const handle = originalHandle ?? toHandle(input.handle || title);
  if (!handle) return { ok: false, error: "Enter a handle using letters and numbers." };

  try {
    if (!originalHandle) {
      const existing = await menusCol().doc(handle).get();
      if (existing.exists || DEFAULT_MENU_HANDLES.includes(handle)) {
        return { ok: false, error: "A menu with that handle already exists." };
      }
    }
    const menu = normalizeMenu(handle, { title, items: input.items });
    await menusCol().doc(handle).set({
      title: menu.title,
      items: menu.items,
      updatedAt: new Date().toISOString(),
    });
    revalidateStorefront(MENUS_TAG);
    return { ok: true, handle };
  } catch (err) {
    return actionError(err);
  }
}

export async function deleteMenu(handle: string): Promise<ActionResult> {
  await requirePermission("content");
  if (DEFAULT_MENU_HANDLES.includes(handle)) {
    return { ok: false, error: "The main menu and footer menu can't be deleted." };
  }
  try {
    await menusCol().doc(handle).delete();
    revalidateStorefront(MENUS_TAG);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the menu.");
  }
}
