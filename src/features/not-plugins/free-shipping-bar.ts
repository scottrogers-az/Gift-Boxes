import type { MinorUnits } from "@/lib/money";
import type { ShippingZone } from "@/features/shipping/types";

export const AMOUNT_PLACEHOLDER = "{amount}";

export interface FreeShippingBarSettings {
  enabled: boolean;
  /** Shown while the cart is under the threshold; `{amount}` is what's left to spend. */
  progressMessage: string;
  successMessage: string;
}

export const FREE_SHIPPING_BAR_DEFAULTS: FreeShippingBarSettings = {
  enabled: false,
  progressMessage: "You're {amount} away from free shipping",
  successMessage: "You've unlocked free shipping!",
};

function message(value: unknown, fallback: string): string {
  const text = typeof value === "string" ? value.trim().slice(0, 120) : "";
  return text || fallback;
}

export function normalizeFreeShippingBarSettings(
  raw: unknown
): FreeShippingBarSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    enabled: r.enabled === true,
    progressMessage: message(
      r.progressMessage,
      FREE_SHIPPING_BAR_DEFAULTS.progressMessage
    ),
    successMessage: message(
      r.successMessage,
      FREE_SHIPPING_BAR_DEFAULTS.successMessage
    ),
  };
}

/**
 * The lowest subtotal at which this zone ships free (0 = always free), or null when it never does.
 * Mirrors `ratePrice` in shipping/rates.ts.
 */
export function freeShippingThreshold(zone: ShippingZone): MinorUnits | null {
  let best: MinorUnits | null = null;
  for (const rate of zone.rates) {
    let min: MinorUnits | null = null;
    if (rate.type === "flat" && rate.priceMinor === 0) min = 0;
    else if (rate.type === "free_over") min = rate.minSubtotalMinor ?? 0;
    else if (
      rate.type === "price_based" &&
      rate.priceMinor === 0 &&
      rate.maxSubtotalMinor === null
    )
      min = rate.minSubtotalMinor ?? 0;
    if (min !== null && (best === null || min < best)) best = min;
  }
  return best;
}
