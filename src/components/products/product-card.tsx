"use client";

import { useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { Heart, Plus } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useWishlist } from "@/context/wishlist-context";
import { useThemeOptions } from "@/components/storefront/theme-context";
import { useStoreTools } from "@/components/storefront/store-tools-context";
import {
  PRODUCT_BADGE_DEFAULTS,
  productCardBadges,
} from "@/features/not-plugins/product-badges";
import { StarRating } from "./star-rating";
import { QuickViewDialog } from "./quick-view-dialog";
import { ProductPrice } from "./product-price";
import { cartLine } from "./use-variant-selection";
import { colorOptionIndex, imageForColor, swatchColor } from "./swatch";
import {
  featuredImage,
  hasOnlyDefaultVariant,
  isProductAvailable,
  isVariantAvailable,
  priceRange,
} from "@/features/products/variants";
import type { Product } from "@/features/products/types";
import type { RatingSummary } from "@/lib/firestore/reviews";
import { cn } from "@/lib/utils";

const MAX_SWATCHES = 5;

interface ProductCardProps {
  product: Product;
  rating?: RatingSummary;
  priority?: boolean;
}

export function ProductCard({
  product,
  rating,
  priority = false,
}: ProductCardProps) {
  const options = useThemeOptions();
  const tools = useStoreTools();
  const { addItem } = useCart();
  const { has, toggle } = useWishlist();
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const colorIndex = colorOptionIndex(product);
  const [color, setColor] = useState<string | null>(null);

  const primary =
    (color !== null && imageForColor(product, colorIndex, color)) ||
    featuredImage(product);
  const secondary =
    options.cardHoverImage && color === null
      ? (product.media.find((m) => m.id !== primary?.id) ?? null)
      : null;
  const { min, max, compareAt } = priceRange(product);
  const available = isProductAvailable(product);
  const badges = productCardBadges(
    product,
    tools.badges ?? PRODUCT_BADGE_DEFAULTS,
    tools.bestsellers.has(product.id),
    Date.now()
  );
  const wishlisted = has(product.id);
  const simple = hasOnlyDefaultVariant(product);
  const href = `/products/${product.handle}`;
  const colorValues = colorIndex >= 0 ? product.options[colorIndex].values : [];

  function handleQuickAdd() {
    const variant = product.variants[0];
    if (simple && variant && isVariantAvailable(variant))
      addItem(cartLine(product, variant));
    else setQuickViewOpen(true);
  }

  return (
    <div className="product-card group/card flex flex-col">
      <div className="product-card__media relative overflow-hidden">
        <Link
          href={href}
          className="block h-full w-full"
          tabIndex={-1}
          aria-hidden
        >
          {primary && (
            <Image
              {...imageProps(primary.src)}
              alt={primary.alt || product.title}
              fill
              priority={priority}
              className={cn(
                "object-cover transition-[opacity,transform] duration-700 ease-out",
                secondary
                  ? "group-hover/card:opacity-0"
                  : "group-hover/card:scale-[1.03]"
              )}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
          )}
          {secondary && (
            <Image
              {...imageProps(secondary.src)}
              alt=""
              fill
              className="scale-[1.02] object-cover opacity-0 transition-[opacity,transform] duration-700 ease-out group-hover/card:scale-100 group-hover/card:opacity-100"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
          )}
        </Link>
        {badges.length > 0 && (
          <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5">
            {badges.map((badge) => (
              <span
                key={badge.label}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide",
                  badge.tone === "accent"
                    ? "bg-[var(--scheme-accent)] text-[var(--background)]"
                    : "bg-background text-foreground"
                )}
              >
                {badge.label}
              </span>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => toggle(product.id)}
          aria-label={
            wishlisted
              ? `Remove ${product.title} from wishlist`
              : `Add ${product.title} to wishlist`
          }
          aria-pressed={wishlisted}
          className="bg-background/85 text-foreground absolute top-3 right-3 flex size-9 items-center justify-center rounded-full opacity-100 backdrop-blur transition-opacity focus-visible:opacity-100 md:opacity-0 md:group-hover/card:opacity-100"
        >
          <Heart
            className={cn("size-4", wishlisted && "fill-current")}
            strokeWidth={1.6}
          />
        </button>
        {options.cardQuickAdd && (
          <div className="absolute inset-x-3 bottom-3 flex gap-2 md:translate-y-2 md:opacity-0 md:transition-all md:duration-300 md:group-focus-within/card:translate-y-0 md:group-focus-within/card:opacity-100 md:group-hover/card:translate-y-0 md:group-hover/card:opacity-100">
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={!available}
              className="btn btn-primary hidden h-10 flex-1 text-xs md:inline-flex"
            >
              {!available
                ? "Sold out"
                : simple
                  ? "Add to cart"
                  : "Choose options"}
            </button>
            <button
              type="button"
              onClick={() => setQuickViewOpen(true)}
              className="btn btn-surface h-10 px-4 text-xs"
              aria-label={`Quick view ${product.title}`}
            >
              <Plus className="size-4 md:hidden" />
              <span className="hidden md:inline">Quick view</span>
            </button>
          </div>
        )}
      </div>

      <div className="product-card__info flex flex-1 flex-col gap-1.5 pt-4">
        <Link
          href={href}
          className="text-[0.95rem] leading-snug font-medium underline-offset-4 hover:underline"
        >
          {product.title}
        </Link>
        <ProductPrice
          price={min}
          compareAtPrice={compareAt}
          from={min !== max}
          className="text-sm"
        />
        {options.cardSwatches && colorValues.length > 1 && (
          <div
            className="mt-1 flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Colours"
          >
            {colorValues.slice(0, MAX_SWATCHES).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setColor((c) => (c === value ? null : value))}
                onMouseEnter={() => setColor(value)}
                aria-label={value}
                aria-pressed={color === value}
                title={value}
                className={cn(
                  "border-border ring-offset-background size-5 rounded-full border ring-offset-2 transition",
                  color === value
                    ? "ring-foreground ring-1"
                    : "hover:ring-foreground/40 hover:ring-1"
                )}
                style={{ background: swatchColor(value) ?? "var(--muted)" }}
              />
            ))}
            {colorValues.length > MAX_SWATCHES && (
              <span className="text-muted-foreground text-xs">
                +{colorValues.length - MAX_SWATCHES}
              </span>
            )}
          </div>
        )}
        {rating && rating.count > 0 && (
          <StarRating rating={rating.average} count={rating.count} />
        )}
      </div>

      <QuickViewDialog
        product={quickViewOpen ? product : null}
        rating={rating}
        open={quickViewOpen}
        onOpenChange={setQuickViewOpen}
      />
    </div>
  );
}
