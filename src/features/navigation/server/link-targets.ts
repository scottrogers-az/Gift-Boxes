import "server-only";

import catalog from "@/config/sample-store/catalog.json";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { listPages } from "@/features/content/server/pages";
import { getPolicies } from "@/features/settings/server/loaders";
import { POLICY_HANDLES } from "@/features/content/types";
import type { MenuItemType } from "@/features/navigation/types";

export interface LinkTarget {
  handle: string;
  title: string;
}

export type LinkTargets = Partial<Record<MenuItemType, LinkTarget[]>>;

async function readHandles(collection: string, fallback: LinkTarget[]): Promise<LinkTarget[]> {
  if (!isAdminConfigured()) return fallback;
  try {
    const snap = await getAdminDb().collection(collection).limit(250).get();
    if (snap.empty) return fallback;
    return snap.docs.map((d) => {
      const data = d.data();
      const handle = typeof data.handle === "string" && data.handle ? data.handle : d.id;
      const title = [data.title, data.name].find((v) => typeof v === "string" && v) ?? handle;
      return { handle, title: String(title) };
    });
  } catch {
    return fallback;
  }
}

/** Options for the menu item link picker. */
export async function listLinkTargets(): Promise<LinkTargets> {
  const [collections, products, { pages }, policies] = await Promise.all([
    readHandles(
      "collections",
      catalog.collections.map((c) => ({ handle: c.handle, title: c.title })),
    ),
    readHandles(
      "products",
      catalog.products.map((p) => ({ handle: p.handle, title: p.title })),
    ),
    listPages(),
    getPolicies(),
  ]);
  return {
    collection: collections,
    product: products,
    page: pages.map((p) => ({ handle: p.handle, title: p.title })),
    policy: POLICY_HANDLES.map((h) => ({ handle: h, title: policies[h].title })),
  };
}
