"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import {
  getRatingSummaries,
  type RatingSummary,
} from "@/lib/firestore/reviews";
import { addRecentlyViewed } from "@/lib/recently-viewed";
import type { Product } from "@/features/products/types";
import type { SettingValue } from "@/features/themes/types";
import type { StickyCartSettings } from "@/features/not-plugins/sticky-cart";
import type { QuantityBreakTier } from "@/features/not-plugins/quantity-breaks";
import type { BackInStockSettings } from "@/features/not-plugins/back-in-stock";
import type {
  Guarantee,
  PaymentMethodId,
} from "@/features/not-plugins/product-badges";
import { ProductGallery } from "./product-gallery";
import { ProductPrice } from "./product-price";
import { QuantityInput } from "./quantity-input";
import { RichText } from "./rich-text";
import { StarRating } from "./star-rating";
import { StickyAddToCart } from "./sticky-add-to-cart";
import { QuantityBreakPicker } from "./quantity-break-picker";
import { BackInStockForm } from "./back-in-stock-form";
import { TrustBadges } from "./trust-badges";
import { VariantPicker } from "./variant-picker";
import { cartLine, useVariantSelection } from "./use-variant-selection";

export interface ProductInfoBlock {
  id: string;
  type: string;
  settings: Record<string, SettingValue>;
  /** Pre-rendered, safe HTML for text and collapsible tab blocks. */
  html?: string;
}

interface ProductDetailProps {
  product: Product;
  blocks: ProductInfoBlock[];
  galleryLayout?: "stacked" | "thumbnails";
  zoom?: boolean;
  /** Not Plugins → Sticky add to cart, when it's on. */
  stickyCart?: StickyCartSettings | null;
  /** Not Plugins → Quantity breaks tiers, when this product gets them. */
  quantityBreaks?: QuantityBreakTier[] | null;
  /** Not Plugins → Back in stock, when it's on. */
  backInStock?: BackInStockSettings | null;
  /** Not Plugins → Product badges: "Only N left" at or below this many units, when on. */
  lowStockThreshold?: number | null;
  trustBadges?: {
    guarantees: Guarantee[];
    paymentMethods: PaymentMethodId[];
  } | null;
}

export function ProductDetail({
  product,
  blocks,
  galleryLayout = "stacked",
  zoom = true,
  stickyCart = null,
  quantityBreaks = null,
  backInStock = null,
  lowStockThreshold = null,
  trustBadges = null,
}: ProductDetailProps) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [rating, setRating] = useState<RatingSummary | null>(null);
  const selection = useVariantSelection(product);
  const variant = selection.selected;
  const canBuy = Boolean(variant) && selection.available;
  const buyButtonsRef = useRef<HTMLDivElement>(null);
  const [pastBuyButtons, setPastBuyButtons] = useState(false);

  // The sticky bar shows once the buy buttons have scrolled up out of view (not before reaching them).
  useEffect(() => {
    const el = buyButtonsRef.current;
    if (!stickyCart || !el) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastBuyButtons(
        !entry.isIntersecting && entry.boundingClientRect.top < 0
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [stickyCart]);

  useEffect(() => {
    addRecentlyViewed(product.id);
    if (!isFirebaseConfigured()) return;
    getRatingSummaries()
      .then((all) => setRating(all[product.id] ?? null))
      .catch(() => {});
  }, [product.id]);

  const lowStock =
    lowStockThreshold !== null &&
    variant?.tracked &&
    variant.inventoryPolicy === "deny" &&
    variant.inventoryQuantity > 0 &&
    variant.inventoryQuantity <= lowStockThreshold
      ? variant.inventoryQuantity
      : null;

  const notifyMe = Boolean(backInStock && variant && !selection.available);

  const buyLabel = !variant
    ? "Unavailable"
    : selection.available
      ? "Add to cart"
      : "Sold out";

  function handleAddToCart() {
    if (!variant || !canBuy) return;
    addItem(cartLine(product, variant), quantity);
  }

  function renderBlock(block: ProductInfoBlock) {
    const s = block.settings;
    switch (block.type) {
      case "vendor":
        return product.vendor ? (
          <p className="eyebrow">{product.vendor}</p>
        ) : null;
      case "title":
        return <h1 className="h1">{product.title}</h1>;
      case "rating":
        return rating && rating.count > 0 ? (
          <StarRating rating={rating.average} count={rating.count} size="md" />
        ) : null;
      case "price":
        return variant ? (
          <div className="space-y-1">
            <ProductPrice
              price={variant.price}
              compareAtPrice={variant.compareAtPrice}
              className="text-xl"
            />
            {s.show_tax_note === true && (
              <p className="text-muted-foreground text-xs">
                Taxes and shipping calculated at checkout.
              </p>
            )}
          </div>
        ) : null;
      case "variant_picker":
        return (
          <VariantPicker
            options={product.options}
            values={selection.values}
            onSelect={selection.selectOption}
            isValueAvailable={selection.isValueAvailable}
            colorStyle={s.picker_type === "pill" ? "pill" : "swatch"}
          />
        );
      case "quantity":
        return <QuantityInput value={quantity} onChange={setQuantity} />;
      case "buy_buttons":
        return (
          <div ref={buyButtonsRef} className="flex flex-col gap-3">
            {quantityBreaks && variant && (
              <QuantityBreakPicker
                tiers={quantityBreaks}
                price={variant.price}
                quantity={quantity}
                onSelect={setQuantity}
              />
            )}
            <button
              type="button"
              className="btn btn-primary h-12 w-full"
              onClick={handleAddToCart}
              disabled={!canBuy}
            >
              {buyLabel}
            </button>
            {s.show_buy_now !== false && !notifyMe && (
              <button
                type="button"
                className="btn btn-outline h-12 w-full"
                onClick={handleAddToCart}
                disabled={!canBuy}
              >
                Buy it now
              </button>
            )}
            {lowStock !== null && (
              <p className="text-sm font-medium">
                Only {lowStock} left in stock
              </p>
            )}
            {notifyMe && backInStock && variant && (
              <BackInStockForm
                key={variant.id}
                settings={backInStock}
                productId={product.id}
                variantId={variant.id}
              />
            )}
            {trustBadges && <TrustBadges {...trustBadges} />}
          </div>
        );
      case "description":
        return (
          <RichText
            html={product.descriptionHtml}
            className="rte text-muted-foreground text-[0.95rem]"
          />
        );
      case "text":
        return block.html ? (
          <div
            className="rte text-muted-foreground text-sm"
            dangerouslySetInnerHTML={{ __html: block.html }}
          />
        ) : null;
      case "collapsible_tab":
        return (
          <details
            className="group/tab border-border border-b"
            open={s.open === true}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
              {String(s.heading || "Details")}
              <ChevronDown className="size-4 transition-transform group-open/tab:rotate-180" />
            </summary>
            <div
              className="rte text-muted-foreground pb-5 text-sm"
              dangerouslySetInnerHTML={{ __html: block.html ?? "" }}
            />
          </details>
        );
      default:
        return null;
    }
  }

  // Consecutive collapsible tabs share one bordered stack.
  const groups: ProductInfoBlock[][] = [];
  for (const block of blocks) {
    const last = groups[groups.length - 1];
    if (
      block.type === "collapsible_tab" &&
      last?.[0].type === "collapsible_tab"
    )
      last.push(block);
    else groups.push([block]);
  }

  return (
    <>
      {stickyCart && blocks.some((b) => b.type === "buy_buttons") && (
        <StickyAddToCart
          settings={stickyCart}
          visible={pastBuyButtons}
          title={product.title}
          variantTitle={
            variant && variant.optionValues.length ? variant.title : null
          }
          image={selection.image?.src ?? null}
          price={variant?.price ?? null}
          compareAtPrice={variant?.compareAtPrice ?? null}
          label={buyLabel}
          disabled={!canBuy}
          onAdd={handleAddToCart}
        />
      )}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-12 lg:gap-20">
        <div>
          <ProductGallery
            media={product.media}
            activeId={selection.image?.id ?? null}
            title={product.title}
            layout={galleryLayout}
            zoom={zoom}
          />
        </div>
        <div className="md:sticky md:top-[calc(var(--header-height,72px)+24px)] md:self-start">
          <div className="flex flex-col gap-6">
            {groups.map((group) =>
              group[0].type === "collapsible_tab" ? (
                <div key={group[0].id} className="border-border border-t">
                  {group.map((block) => (
                    <div key={block.id}>{renderBlock(block)}</div>
                  ))}
                </div>
              ) : (
                <div key={group[0].id}>{renderBlock(group[0])}</div>
              )
            )}
          </div>
        </div>
      </div>
    </>
  );
}
