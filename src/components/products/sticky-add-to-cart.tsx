"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import type { StickyCartSettings } from "@/features/not-plugins/sticky-cart";
import type { MinorUnits } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ProductPrice } from "./product-price";

/** Product page bar shown while the main buy buttons are off screen (see ProductDetail). */
export function StickyAddToCart({
  settings,
  visible,
  title,
  variantTitle,
  image,
  price,
  compareAtPrice,
  label,
  disabled,
  onAdd,
}: {
  settings: StickyCartSettings;
  visible: boolean;
  title: string;
  variantTitle: string | null;
  image: string | null;
  price: MinorUnits | null;
  compareAtPrice: MinorUnits | null;
  label: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  // While the bar is on screen (on this device), bottom widgets (sales pop, cookie banner) sit
  // above it and the page gets matching bottom padding so the footer isn't covered.
  useEffect(() => {
    const root = document.documentElement;
    const bar = barRef.current;
    const clear = () => {
      root.style.removeProperty("--sticky-cart-offset");
      document.body.style.removeProperty("padding-bottom");
    };
    if (!visible || !bar) return clear;
    const apply = () => {
      const height = bar.offsetHeight;
      if (height === 0) return clear();
      root.style.setProperty("--sticky-cart-offset", `${height}px`);
      document.body.style.paddingBottom = `${height}px`;
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      clear();
    };
  }, [visible]);

  return (
    <div
      ref={barRef}
      aria-hidden={!visible}
      className={cn(
        "scheme-1 border-border bg-background text-foreground fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] transition-transform duration-300",
        visible ? "translate-y-0" : "pointer-events-none translate-y-full",
        settings.devices === "mobile" && "md:hidden",
        settings.devices === "desktop" && "hidden md:block"
      )}
    >
      {/* Room on the right for the chat bubble when chat is on. */}
      <div
        className={cn(
          "page-width flex items-center gap-3 py-2.5",
          process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID && "pr-20"
        )}
      >
        {image && (
          <div className="bg-muted relative hidden size-11 shrink-0 overflow-hidden rounded-md sm:block">
            <Image
              {...imageProps(image)}
              alt={title}
              fill
              sizes="44px"
              className="object-cover"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {settings.showVariant && variantTitle && (
            <p className="text-muted-foreground truncate text-xs">
              {variantTitle}
            </p>
          )}
          {price !== null && (
            <ProductPrice
              price={price}
              compareAtPrice={compareAtPrice}
              className="text-sm sm:hidden"
            />
          )}
        </div>
        {price !== null && (
          <ProductPrice
            price={price}
            compareAtPrice={compareAtPrice}
            className="hidden text-sm sm:inline-flex"
          />
        )}
        <button
          type="button"
          className="btn btn-primary h-10 shrink-0 px-5"
          onClick={onAdd}
          disabled={disabled}
          tabIndex={visible ? 0 : -1}
        >
          {label}
        </button>
      </div>
    </div>
  );
}
