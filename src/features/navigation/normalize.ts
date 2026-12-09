import { asRecord, iso, nullableStr, oneOf, str } from "@/features/settings/normalize";
import { menuItemUrl, MENU_ITEM_TYPES } from "@/features/navigation/links";
import { MAX_MENU_DEPTH, type Menu, type MenuItem, type MenuItemType } from "@/features/navigation/types";

const TYPES = MENU_ITEM_TYPES.map((t) => t.value) as MenuItemType[];

function normalizeItems(value: unknown, depth: number, path: string): MenuItem[] {
  if (!Array.isArray(value) || depth > MAX_MENU_DEPTH) return [];
  return value.slice(0, 50).flatMap((entry, index): MenuItem[] => {
    const raw = asRecord(entry);
    const title = str(raw.title, "", 100);
    if (!title) return [];
    const type = oneOf(raw.type, TYPES, "http");
    const resourceId = nullableStr(raw.resourceId, 200);
    const id = str(raw.id, "", 60).replace(/[^a-zA-Z0-9_-]/g, "") || `${path}${index + 1}`;
    return [
      {
        id,
        title,
        type,
        resourceId,
        url: menuItemUrl(type, resourceId, str(raw.url, "", 2000)),
        items: normalizeItems(raw.items, depth + 1, `${id}-`),
      },
    ];
  });
}

export function normalizeMenu(handle: string, value: unknown): Menu {
  const raw = asRecord(value);
  return {
    handle,
    title: str(raw.title, handle, 100) || handle,
    items: normalizeItems(raw.items, 1, "item-"),
    updatedAt: iso(raw.updatedAt),
  };
}
