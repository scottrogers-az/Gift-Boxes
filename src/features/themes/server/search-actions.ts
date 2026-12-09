"use server";

import { featuredImage, priceRange } from "@/features/products/variants";
import { searchStorefront } from "./search";

export interface PredictiveResults {
  products: { handle: string; title: string; image: string | null; price: number; compareAt: number | null }[];
  collections: { handle: string; title: string }[];
  pages: { handle: string; title: string }[];
}

const EMPTY: PredictiveResults = { products: [], collections: [], pages: [] };

/** Public read for the header's predictive search dropdown. */
export async function predictiveSearch(query: unknown): Promise<PredictiveResults> {
  if (typeof query !== "string" || query.trim().length < 2) return EMPTY;
  const results = await searchStorefront(query);
  return {
    products: results.products.slice(0, 4).map((p) => {
      const { min, compareAt } = priceRange(p);
      return { handle: p.handle, title: p.title, image: featuredImage(p)?.src ?? null, price: min, compareAt };
    }),
    collections: results.collections.slice(0, 3).map((c) => ({ handle: c.handle, title: c.title })),
    pages: results.pages.slice(0, 3).map((p) => ({ handle: p.handle, title: p.title })),
  };
}
