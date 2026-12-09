import { storeHomeHref } from "@/lib/storefront/home-href";
import { isSafeHref } from "@/features/content/markdown";
import type { MenuItem, MenuItemType } from "@/features/navigation/types";

export const MENU_ITEM_TYPES: { value: MenuItemType; label: string; needsResource: boolean }[] = [
  { value: "frontpage", label: "Home page", needsResource: false },
  { value: "catalog", label: "All products", needsResource: false },
  { value: "collection", label: "Collection", needsResource: true },
  { value: "product", label: "Product", needsResource: true },
  { value: "page", label: "Page", needsResource: true },
  { value: "policy", label: "Policy", needsResource: true },
  { value: "search", label: "Search", needsResource: false },
  { value: "http", label: "Web address", needsResource: false },
];

/** The stored URL for a menu item, derived from what it links to. */
export function menuItemUrl(type: MenuItemType, resourceId: string | null, url: string): string {
  const id = encodeURIComponent(resourceId ?? "");
  switch (type) {
    case "frontpage":
      return "/";
    case "catalog":
      return "/collections/all";
    case "collection":
      return `/collections/${id}`;
    case "product":
      return `/products/${id}`;
    case "page":
      return `/pages/${id}`;
    case "policy":
      return `/policies/${id}`;
    case "search":
      return "/search";
    case "http":
      return isSafeHref(url.trim()) ? url.trim() : "#";
  }
}

/** Where a storefront link should point; the home link follows storeHomeHref(). */
export function menuItemHref(item: Pick<MenuItem, "type" | "url">): string {
  return item.type === "frontpage" ? storeHomeHref() : item.url;
}
