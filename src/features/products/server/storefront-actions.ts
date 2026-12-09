"use server";

import { getStorefrontProductsByIds } from "./storefront";
import type { Product } from "@/features/products/types";

/** Public read for wishlist and recently viewed; returns active products only. */
export async function fetchStorefrontProducts(ids: unknown): Promise<Product[]> {
  if (!Array.isArray(ids)) return [];
  const clean = ids.filter((id): id is string => typeof id === "string").slice(0, 50);
  return getStorefrontProductsByIds(clean);
}
