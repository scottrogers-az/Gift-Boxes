import "server-only";

import { unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";

const WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

/** Product ids by units sold in the last 90 days of paid, uncancelled orders, best first. */
export async function rankBestSellerIds(): Promise<string[]> {
  if (!isAdminConfigured()) return [];
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const snap = await getAdminDb()
    .collection("orders")
    .where("createdAt", ">=", since)
    .orderBy("createdAt", "desc")
    .limit(2000)
    .get();
  const units = new Map<string, number>();
  for (const doc of snap.docs) {
    if (
      !["paid", "partially_refunded"].includes(doc.get("financialStatus")) ||
      doc.get("cancelledAt")
    )
      continue;
    for (const line of (doc.get("lineItems") as
      | { productId?: string | null; quantity?: number }[]
      | undefined) ?? []) {
      if (line.productId)
        units.set(
          line.productId,
          (units.get(line.productId) ?? 0) + (Number(line.quantity) || 0)
        );
    }
  }
  return [...units.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

const cachedRanking = unstable_cache(rankBestSellerIds, ["best-seller-ids"], {
  revalidate: 3600,
});

/** The storefront's "Bestseller" badges: the top `count`, refreshed hourly. */
export async function topBestSellerIds(count: number): Promise<string[]> {
  try {
    return (await cachedRanking()).slice(0, count);
  } catch (err) {
    console.warn("[best-sellers] couldn't rank products", err);
    return [];
  }
}
