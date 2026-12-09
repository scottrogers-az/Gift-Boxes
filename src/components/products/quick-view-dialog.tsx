"use client";

import { useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { VariantPicker } from "./variant-picker";
import { StarRating } from "./star-rating";
import { ProductPrice } from "./product-price";
import { QuantityInput } from "./quantity-input";
import { cartLine, useVariantSelection } from "./use-variant-selection";
import type { Product } from "@/features/products/types";
import type { RatingSummary } from "@/lib/firestore/reviews";

interface QuickViewDialogProps {
  product: Product | null;
  rating?: RatingSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickViewDialog({ product, rating, open, onOpenChange }: QuickViewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl p-0 sm:max-w-4xl">
        {product && (
          <QuickViewBody key={product.id} product={product} rating={rating} onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function QuickViewBody({ product, rating, onClose }: { product: Product; rating?: RatingSummary; onClose: () => void }) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const selection = useVariantSelection(product);
  const variant = selection.selected;

  function handleAdd() {
    if (!variant || !selection.available) return;
    addItem(cartLine(product, variant), quantity);
    onClose();
  }

  return (
    <div className="grid md:grid-cols-2">
      <div className="relative aspect-[4/5] bg-muted md:aspect-auto md:min-h-[520px]">
        {selection.image && (
          <Image
            {...imageProps(selection.image.src)}
            alt={selection.image.alt || product.title}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 450px"
          />
        )}
      </div>
      <div className="flex flex-col p-6 md:p-8">
        <DialogHeader className="p-0 text-left">
          {product.vendor && <p className="eyebrow">{product.vendor}</p>}
          <DialogTitle className="h3 mt-1">{product.title}</DialogTitle>
        </DialogHeader>
        {rating && rating.count > 0 && (
          <div className="mt-2">
            <StarRating rating={rating.average} count={rating.count} />
          </div>
        )}
        {variant && (
          <ProductPrice price={variant.price} compareAtPrice={variant.compareAtPrice} className="mt-3 text-lg" />
        )}
        <div className="mt-6">
          <VariantPicker
            options={product.options}
            values={selection.values}
            onSelect={selection.selectOption}
            isValueAvailable={selection.isValueAvailable}
          />
        </div>
        <div className="mt-6">
          <QuantityInput value={quantity} onChange={setQuantity} />
        </div>
        <div className="mt-auto space-y-3 pt-8">
          <button type="button" className="btn btn-primary w-full" disabled={!variant || !selection.available} onClick={handleAdd}>
            {!variant ? "Unavailable" : selection.available ? "Add to cart" : "Sold out"}
          </button>
          <Link
            href={`/products/${product.handle}`}
            onClick={onClose}
            className="flex items-center justify-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            View full details
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
