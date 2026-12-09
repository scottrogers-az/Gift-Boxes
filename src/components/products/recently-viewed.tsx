"use client";

import { useEffect, useState } from "react";
import { getRecentlyViewed } from "@/lib/recently-viewed";
import { fetchStorefrontProducts } from "@/features/products/server/storefront-actions";
import { ProductCardGrid } from "./product-card-grid";
import type { Product } from "@/features/products/types";

interface RecentlyViewedProps {
  excludeId?: string;
  max?: number;
  title?: string;
  columns?: number;
  /** Shown instead of nothing when there's no history (the theme editor's preview). */
  emptyHint?: string;
}

export function RecentlyViewed({
  excludeId,
  max = 4,
  title = "Recently viewed",
  columns = 4,
  emptyHint,
}: RecentlyViewedProps) {
  const [items, setItems] = useState<Product[]>([]);

  useEffect(() => {
    const ids = getRecentlyViewed().filter((id) => id !== excludeId).slice(0, max);
    if (ids.length === 0) {
      setItems([]);
      return;
    }
    let cancelled = false;
    fetchStorefrontProducts(ids)
      .then((products) => !cancelled && setItems(products))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [excludeId, max]);

  if (items.length === 0) {
    if (!emptyHint) return null;
    return (
      <div>
        {title && <h2 className="h3 mb-6">{title}</h2>}
        <p className="rounded-[var(--card-radius,0.75rem)] border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {emptyHint}
        </p>
      </div>
    );
  }

  return (
    <div>
      {title && <h2 className="h3 mb-8">{title}</h2>}
      <ProductCardGrid products={items} columns={columns} />
    </div>
  );
}
