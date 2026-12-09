"use server";

import { listProducts } from "@/features/products/server/storefront";
import type { SalesPopEntry } from "@/features/orders/sales-pop";

const MIN = 60_000;

// Fictional shoppers; times are relative to each visit so the feed always looks recent.
const DEMO_BUYERS = [
  { buyer: "Chloe M.", city: "Sydney", ago: 4 * MIN },
  { buyer: "Jack H.", city: "Melbourne", ago: 19 * MIN },
  { buyer: "Ava S.", city: "Brisbane", ago: 46 * MIN },
  { buyer: "Lucas B.", city: "Auckland", ago: 2 * 60 * MIN + 10 * MIN },
  { buyer: "Grace N.", city: "Perth", ago: 5 * 60 * MIN + 25 * MIN },
];

/**
 * Settings → Not Plugins → Sales pop → "Show demo sales": five sales built from the store's own
 * best-selling active products (product title and image only, as in a real feed entry). Public,
 * since product titles and images are already on the storefront; nothing is written.
 */
export async function getDemoSalesPopAction(): Promise<SalesPopEntry[]> {
  try {
    const { products } = await listProducts({ sort: "best-selling", pageSize: 12 });
    const withImage = products.filter((p) => p.media[0]?.src);
    const pool = withImage.length > 0 ? withImage : products;
    if (pool.length === 0) return [];
    const now = Date.now();
    return DEMO_BUYERS.map((b, i) => {
      const product = pool[i % pool.length];
      return {
        id: `demo-${i + 1}`,
        buyer: b.buyer,
        city: b.city,
        productTitle: product.title,
        productImage: product.media[0]?.src ?? null,
        createdAt: new Date(now - b.ago).toISOString(),
        source: "seed",
      };
    });
  } catch {
    return [];
  }
}
