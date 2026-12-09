import { isSafeHref } from "@/features/content/markdown";
import { menuItemHref } from "@/features/navigation/links";
import { storeHomeHref } from "@/lib/storefront/home-href";
import type { Menu } from "@/features/navigation/types";
import type { HeaderLink } from "@/components/storefront/site-header";

/** A link setting as a storefront href; "/" follows storeHomeHref(). */
export function themeHref(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!url || !isSafeHref(url)) return "";
  return url === "/" ? storeHomeHref() : url;
}

export function menuLinks(menu: Menu | null): HeaderLink[] {
  return (menu?.items ?? []).map((item) => ({
    title: item.title,
    href: menuItemHref(item),
    items: item.items.map((child) => ({ title: child.title, href: menuItemHref(child), items: [] })),
  }));
}
