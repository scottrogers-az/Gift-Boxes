import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_MENUS } from "@/config/store-defaults";
import { normalizeMenu } from "@/features/navigation/normalize";
import type { Menu } from "@/features/navigation/types";

export const MENUS_TAG = "content:menus";
export const DEFAULT_MENU_HANDLES = DEFAULT_MENUS.map((m) => m.handle);

export function menusCol() {
  return getAdminDb().collection("menus");
}

// Default menus (main-menu, footer) are served from code until the owner saves them.
async function readMenus(): Promise<Menu[]> {
  const snap = await menusCol().get();
  const stored = new Map(snap.docs.map((d) => [d.id, normalizeMenu(d.id, d.data())]));
  const defaults = DEFAULT_MENUS.map((m) => stored.get(m.handle) ?? m);
  const custom = [...stored.values()].filter((m) => !DEFAULT_MENU_HANDLES.includes(m.handle));
  return [...defaults, ...custom];
}

const readMenusCached = unstable_cache(readMenus, ["content-menus"], { tags: [MENUS_TAG] });

export const listMenus = cache(async (): Promise<Menu[]> => {
  if (!isAdminConfigured()) return DEFAULT_MENUS;
  try {
    return await readMenusCached();
  } catch (err) {
    console.warn("Failed to read menus, using defaults", err);
    return DEFAULT_MENUS;
  }
});

export async function getMenu(handle: string): Promise<Menu | null> {
  return (await listMenus()).find((m) => m.handle === handle) ?? null;
}
