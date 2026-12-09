"use client";

import { useEffect, useState } from "react";
import { getRatingSummaries, type RatingSummary } from "@/lib/firestore/reviews";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { ProductCard } from "./product-card";
import type { Product } from "@/features/products/types";
import { cn } from "@/lib/utils";

const COLUMNS: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};

export function ProductCardGrid({
  products,
  className,
  priorityCount = 0,
  columns = 4,
}: {
  products: Product[];
  className?: string;
  priorityCount?: number;
  columns?: number;
}) {
  const [ratings, setRatings] = useState<Record<string, RatingSummary>>({});

  useEffect(() => {
    if (!isFirebaseConfigured() || products.length === 0) return;
    getRatingSummaries().then(setRatings).catch(() => {});
  }, [products.length]);

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6",
        COLUMNS[columns] ?? COLUMNS[4],
        className,
      )}
    >
      {products.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          rating={ratings[product.id]}
          priority={index < priorityCount}
        />
      ))}
    </div>
  );
}
