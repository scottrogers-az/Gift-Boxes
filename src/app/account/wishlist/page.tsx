"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useWishlist } from "@/context/wishlist-context";
import { fetchStorefrontProducts } from "@/features/products/server/storefront-actions";
import { ProductCardGrid } from "@/components/products/product-card-grid";
import type { Product } from "@/features/products/types";
import { Button } from "@/components/ui/button";

export default function WishlistPage() {
  const { ids } = useWishlist();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (ids.length === 0) {
      setProducts([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchStorefrontProducts(ids)
      .then((list) => !cancelled && setProducts(list))
      .catch(() => !cancelled && setProducts([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ids]);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">My Wishlist</h2>
        <p className="text-muted-foreground">
          {ids.length === 0
            ? "You haven't saved any products yet."
            : `${ids.length} saved ${ids.length === 1 ? "item" : "items"}`}
        </p>
      </div>

      {loading ? (
        <p className="text-muted-foreground">Loading...</p>
      ) : products.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-xl border border-dashed text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Heart className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-4 text-base font-semibold">Nothing saved yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Tap the heart on any product to save it here.
          </p>
          <Button render={<Link href="/products" />} nativeButton={false} className="mt-4" size="sm">
            Browse products
          </Button>
        </div>
      ) : (
        <ProductCardGrid products={products} />
      )}
    </div>
  );
}
