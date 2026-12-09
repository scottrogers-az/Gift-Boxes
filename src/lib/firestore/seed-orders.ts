import "server-only";

import { salesPopFeedCol } from "@/features/orders/server/sales-pop-feed";
import type { SalesPopEntry } from "@/features/orders/sales-pop";

const HOUR = 60 * 60 * 1000;
const MIN = 60 * 1000;

// Demo entries for the storefront sales-pop toast (never real orders).
const SEED_FEED: (Omit<SalesPopEntry, "id" | "createdAt" | "source"> & { id: string; offset: number })[] = [
  { id: "seed-1", buyer: "Liam T.", city: "Melbourne", productTitle: "Everyday Bottle", productImage: "/sample/products/everyday-bottle-sage.webp", offset: 12 * MIN },
  { id: "seed-2", buyer: "Emma W.", city: "Auckland", productTitle: "Trail Bottle 1L", productImage: "/sample/products/trail-bottle-charcoal.webp", offset: 1.5 * HOUR },
  { id: "seed-3", buyer: "Sophie R.", city: "Sydney", productTitle: "City Tumbler", productImage: "/sample/products/city-tumbler-sage.webp", offset: 3 * HOUR },
  { id: "seed-4", buyer: "James C.", city: "Brisbane", productTitle: "Commuter Coffee Cup", productImage: "/sample/products/commuter-cup-sand.webp", offset: 5 * HOUR },
  { id: "seed-5", buyer: "Olivia P.", city: "London", productTitle: "Sport Flip Bottle", productImage: "/sample/products/sport-bottle-white.webp", offset: 8 * HOUR },
  { id: "seed-6", buyer: "Noah K.", city: "Toronto", productTitle: "Kids Sipper", productImage: "/sample/products/kids-sipper-terracotta.webp", offset: 14 * HOUR },
  { id: "seed-7", buyer: "Mia L.", city: "Perth", productTitle: "Everyday Bottle", productImage: "/sample/products/everyday-bottle-sand.webp", offset: 22 * HOUR },
  { id: "seed-8", buyer: "Ethan J.", city: "New York", productTitle: "City Tumbler", productImage: "/sample/products/city-tumbler-white.webp", offset: 30 * HOUR },
];

export async function seedSalesPopFeed(): Promise<number> {
  const now = Date.now();
  const batch = salesPopFeedCol().firestore.batch();
  for (const { id, offset, ...entry } of SEED_FEED) {
    const doc: Omit<SalesPopEntry, "id"> = { ...entry, source: "seed", createdAt: new Date(now - offset).toISOString() };
    batch.set(salesPopFeedCol().doc(id), doc);
  }
  await batch.commit();
  return SEED_FEED.length;
}

export async function clearSeedSalesPopFeed(): Promise<number> {
  const snap = await salesPopFeedCol().where("source", "==", "seed").get();
  const batch = salesPopFeedCol().firestore.batch();
  for (const doc of snap.docs) batch.delete(doc.ref);
  await batch.commit();
  return snap.size;
}

export async function listSalesPopFeed(max = 50): Promise<SalesPopEntry[]> {
  const snap = await salesPopFeedCol().orderBy("createdAt", "desc").limit(max).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<SalesPopEntry, "id">), id: d.id }));
}

export async function deleteSalesPopEntry(id: string): Promise<void> {
  await salesPopFeedCol().doc(id).delete();
}
