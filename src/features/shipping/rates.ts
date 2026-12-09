import type { MinorUnits } from "@/lib/money";
import type { ShippingRate, ShippingZone } from "@/features/shipping/types";

export const REST_OF_WORLD_CODE = "*";
/** Stripe Checkout accepts at most this many shipping options per session. */
export const MAX_SHIPPING_OPTIONS = 5;

export interface ShippingChoice {
  zoneId: string;
  zoneName: string;
  rateId: string;
  label: string;
  price: MinorUnits;
}

export function zoneForCountry(zones: ShippingZone[], countryCode: string | null | undefined): ShippingZone | null {
  const code = countryCode?.toUpperCase();
  if (code) {
    const explicit = zones.find((z) => z.countries.includes(code));
    if (explicit) return explicit;
  }
  return zones.find((z) => z.countries.includes(REST_OF_WORLD_CODE)) ?? null;
}

/** The price a rate charges for this subtotal, or null when it isn't offered. */
export function ratePrice(rate: ShippingRate, subtotal: MinorUnits): MinorUnits | null {
  const min = rate.minSubtotalMinor ?? 0;
  switch (rate.type) {
    case "flat":
      return rate.priceMinor;
    case "price_based":
      if (subtotal < min) return null;
      if (rate.maxSubtotalMinor !== null && subtotal > rate.maxSubtotalMinor) return null;
      return rate.priceMinor;
    case "free_over":
      return subtotal >= min ? 0 : null;
    default:
      return null;
  }
}

export function eligibleRates(zone: ShippingZone, subtotal: MinorUnits): { rate: ShippingRate; price: MinorUnits }[] {
  return zone.rates.flatMap((rate) => {
    const price = ratePrice(rate, subtotal);
    return price === null ? [] : [{ rate, price }];
  });
}

/**
 * Stripe's hosted Checkout shows one static list of shipping options, whatever address the
 * customer enters. So the list holds every zone's eligible rates (labelled by zone when there
 * are several), the zone covering `preferredCountry` first, cheapest first within a zone; the
 * webhook flags an order whose chosen rate's zone doesn't cover the shipping country.
 */
export function shippingChoices(
  zones: ShippingZone[],
  subtotal: MinorUnits,
  preferredCountry?: string | null,
): ShippingChoice[] {
  const usable = zones.filter((z) => z.countries.length > 0 && z.rates.length > 0);
  const preferred = zoneForCountry(usable, preferredCountry);
  const ordered = preferred ? [preferred, ...usable.filter((z) => z.id !== preferred.id)] : usable;
  const labelZones = ordered.length > 1;
  const seen = new Set<string>();
  const choices: ShippingChoice[] = [];
  for (const zone of ordered) {
    const rates = eligibleRates(zone, subtotal).sort((a, b) => a.price - b.price);
    for (const { rate, price } of rates) {
      const namesZone = rate.name.toLowerCase().includes(zone.name.toLowerCase());
      const label = labelZones && !namesZone ? `${rate.name} (${zone.name})` : rate.name;
      const key = `${label}\u0000${price}`;
      if (seen.has(key)) continue;
      seen.add(key);
      choices.push({ zoneId: zone.id, zoneName: zone.name, rateId: rate.id, label, price });
    }
  }
  return choices.slice(0, MAX_SHIPPING_OPTIONS);
}

export function zoneCoversCountry(zones: ShippingZone[], zoneId: string, countryCode: string | null): boolean {
  if (!countryCode) return true;
  return zoneForCountry(zones, countryCode)?.id === zoneId;
}
