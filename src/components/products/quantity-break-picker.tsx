"use client";

import { useFormatMoney } from "@/context/currency-context";
import {
  breakUnitPrice,
  type QuantityBreakTier,
} from "@/features/not-plugins/quantity-breaks";
import type { MinorUnits } from "@/lib/money";
import { cn } from "@/lib/utils";

/** "Buy more, save more" options above the buy buttons; choosing one sets the quantity. */
export function QuantityBreakPicker({
  tiers,
  price,
  quantity,
  onSelect,
}: {
  tiers: QuantityBreakTier[];
  price: MinorUnits;
  quantity: number;
  onSelect: (quantity: number) => void;
}) {
  const formatMoney = useFormatMoney();
  const options = [{ minQuantity: 1, percentOff: 0, label: "" }, ...tiers];
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Buy more, save more</legend>
      {options.map((o) => {
        const unit = o.percentOff ? breakUnitPrice(price, o.percentOff) : price;
        const selected = quantity === o.minQuantity;
        return (
          <label
            key={o.minQuantity}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-[var(--input-radius,8px)] border px-3 py-2.5 transition-colors",
              selected
                ? "border-foreground"
                : "border-border hover:border-foreground/50"
            )}
          >
            <input
              type="radio"
              name="quantity-break"
              className="accent-current"
              checked={selected}
              onChange={() => onSelect(o.minQuantity)}
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {o.minQuantity === 1 ? "1 item" : `Buy ${o.minQuantity}`}
                {o.percentOff > 0 && (
                  <span className="text-muted-foreground text-xs">
                    Save {o.percentOff}%
                  </span>
                )}
                {o.label && (
                  <span className="bg-foreground text-background rounded-full px-2 py-0.5 text-[11px]">
                    {o.label}
                  </span>
                )}
              </span>
              {o.minQuantity > 1 && (
                <span className="text-muted-foreground block text-xs">
                  {formatMoney(unit)} each
                </span>
              )}
            </span>
            <span className="text-right text-sm tabular-nums">
              <span className="block font-medium">
                {formatMoney(unit * o.minQuantity)}
              </span>
              {o.percentOff > 0 && (
                <s className="text-muted-foreground block text-xs">
                  {formatMoney(price * o.minQuantity)}
                </s>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
