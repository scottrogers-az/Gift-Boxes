"use client";

import { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useFormatMoney } from "@/context/currency-context";
import { useStoreTools } from "@/components/storefront/store-tools-context";
import { AMOUNT_PLACEHOLDER } from "@/features/not-plugins/free-shipping-bar";
import { freeShippingThresholdAction } from "@/features/not-plugins/server/storefront-actions";
import type { MinorUnits } from "@/lib/money";
import { cn } from "@/lib/utils";

// One lookup per page load, shared by the drawer and the cart page.
let thresholdRequest: Promise<MinorUnits | null> | null = null;

/** Not Plugins → Free shipping bar: progress towards the free-shipping minimum of the shopper's zone. */
export function FreeShippingBar({ className }: { className?: string }) {
  const { freeShippingBar: settings } = useStoreTools();
  const { totalPrice, items } = useCart();
  const formatMoney = useFormatMoney();
  const [threshold, setThreshold] = useState<MinorUnits | null>(null);
  const hasItems = items.length > 0;

  useEffect(() => {
    if (!settings || !hasItems) return;
    thresholdRequest ??= freeShippingThresholdAction().catch(() => {
      thresholdRequest = null;
      return null;
    });
    let stale = false;
    thresholdRequest.then((t) => {
      if (!stale) setThreshold(t);
    });
    return () => {
      stale = true;
    };
  }, [settings, hasItems]);

  if (!settings || !hasItems || threshold === null) return null;
  const remaining = Math.max(0, threshold - totalPrice);
  const progress = Math.min(100, Math.round((totalPrice / threshold) * 100));
  const hasAmount = settings.progressMessage.includes(AMOUNT_PLACEHOLDER);
  const [before, after = ""] =
    settings.progressMessage.split(AMOUNT_PLACEHOLDER);
  return (
    <div className={cn("space-y-2", className)} role="status">
      <p className="flex items-center gap-2 text-sm">
        <Truck className="size-4 shrink-0" strokeWidth={1.6} aria-hidden />
        {remaining > 0 ? (
          <span>
            {before}
            {hasAmount && (
              <strong className="font-semibold tabular-nums">
                {formatMoney(remaining)}
              </strong>
            )}
            {after}
          </span>
        ) : (
          <span>{settings.successMessage}</span>
        )}
      </p>
      <div className="bg-foreground/10 h-1.5 overflow-hidden rounded-full">
        <div
          className="bg-foreground h-full rounded-full transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
