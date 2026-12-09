import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime } from "@/features/shared/types";

/**
 * flat: always offered at `priceMinor`.
 * price_based: offered when the subtotal is within [minSubtotalMinor, maxSubtotalMinor].
 * free_over: free once the subtotal reaches `minSubtotalMinor`.
 */
export type ShippingRateType = "flat" | "price_based" | "free_over";

export interface ShippingRate {
  id: string;
  name: string;
  type: ShippingRateType;
  priceMinor: MinorUnits;
  minSubtotalMinor: MinorUnits | null;
  maxSubtotalMinor: MinorUnits | null;
}

export interface ShippingZone {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2 codes; "*" means rest of world. */
  countries: string[];
  rates: ShippingRate[];
}

export interface ShippingSettings {
  zones: ShippingZone[];
  updatedAt: IsoDateTime | null;
}
