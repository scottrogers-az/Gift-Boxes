"use server";

import { parseCheckoutLines } from "@/features/checkout/lines";
import { getStorefrontProductsByIds } from "@/features/products/server/storefront";
import { applyQuantityBreaks } from "@/features/not-plugins/quantity-breaks";
import { getQuantityBreakSettings } from "@/features/not-plugins/server/settings";
import type { MinorUnits } from "@/lib/money";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isAdminConfigured } from "@/lib/firebase/admin";
import type { ActionResult } from "@/features/settings/action-result";
import { cleanEmail } from "@/features/marketing/email-address";
import { subscribeEmail } from "@/features/marketing/server/subscribe";
import { getBackInStockSettings } from "@/features/not-plugins/server/settings";
import {
  BackInStockInputError,
  requestBackInStock,
} from "@/features/not-plugins/server/back-in-stock";
import { headers } from "next/headers";
import {
  getShippingSettings,
  getStoreSettings,
} from "@/features/settings/server/loaders";
import { zoneForCountry } from "@/features/shipping/rates";
import { freeShippingThreshold } from "@/features/not-plugins/free-shipping-bar";
import { getFreeShippingBarSettings } from "@/features/not-plugins/server/settings";

export interface BreakPrice {
  price: MinorUnits;
  compareAtPrice: MinorUnits;
  percentOff: number;
}

export type QuantityBreakPrices =
  | { enabled: false }
  | { enabled: true; prices: Record<string, BreakPrice> };

/**
 * Public: quantity break prices for the cart, keyed by `productId::variantId`, computed the same way
 * as checkout (Firestore prices, same rules), so the cart total matches what Stripe charges.
 */
export async function quantityBreakPricesAction(
  rawLines: unknown
): Promise<QuantityBreakPrices> {
  const settings = await getQuantityBreakSettings();
  if (!settings.enabled || settings.tiers.length === 0)
    return { enabled: false };
  const inputs = parseCheckoutLines(rawLines);
  if (!inputs) return { enabled: true, prices: {} };
  const products = new Map(
    (
      await getStorefrontProductsByIds([
        ...new Set(inputs.map((l) => l.productId)),
      ])
    ).map((p) => [p.id, p])
  );
  const lines = inputs.flatMap((l) => {
    const product = products.get(l.productId);
    const variant = product?.variants.find((v) => v.id === l.variantId);
    if (!product || !variant) return [];
    return [
      { ...l, price: variant.price, collectionIds: product.collectionIds },
    ];
  });
  const prices: Record<string, BreakPrice> = {};
  for (const l of applyQuantityBreaks(lines, settings)) {
    if (l.quantityBreakPercent && l.compareAtPrice !== undefined) {
      prices[`${l.productId}::${l.variantId}`] = {
        price: l.price,
        compareAtPrice: l.compareAtPrice,
        percentOff: l.quantityBreakPercent,
      };
    }
  }
  return { enabled: true, prices };
}

/**
 * Public: the cart subtotal that unlocks free shipping for this shopper, from the shipping zone
 * covering their country (Vercel's geo header), else the store's own country. Null when that zone
 * has no free rate, always ships free, or the bar is off.
 */
export async function freeShippingThresholdAction(): Promise<MinorUnits | null> {
  const settings = await getFreeShippingBarSettings();
  if (!settings.enabled) return null;
  const [shipping, store, h] = await Promise.all([
    getShippingSettings(),
    getStoreSettings(),
    headers(),
  ]);
  const zones = shipping.zones.filter(
    (z) => z.countries.length > 0 && z.rates.length > 0
  );
  const zone = zoneForCountry(
    zones,
    h.get("x-vercel-ip-country") ?? store.address.countryCode
  );
  const threshold = zone ? freeShippingThreshold(zone) : null;
  return threshold && threshold > 0 ? threshold : null;
}

const HOUR = 60 * 60 * 1000;

/** Public: "Notify me when it's back" on a sold-out variant. Rate-limited per IP. */
export async function requestBackInStockAction(input: {
  email: unknown;
  productId: unknown;
  variantId: unknown;
  marketing: unknown;
}): Promise<ActionResult> {
  const email = cleanEmail(input?.email);
  if (!email) return { ok: false, error: "Enter a valid email address." };
  const productId = typeof input.productId === "string" ? input.productId : "";
  const variantId =
    typeof input.variantId === "string" ? input.variantId.slice(0, 128) : "";
  if (!isAdminConfigured())
    return { ok: false, error: "Stock alerts aren't available yet." };
  if (!(await rateLimit(`back-in-stock:${await clientIp()}`, 10, HOUR))) {
    return {
      ok: false,
      error: "Too many requests from your connection. Try again later.",
    };
  }
  try {
    await requestBackInStock({ email, productId, variantId });
  } catch (err) {
    if (err instanceof BackInStockInputError)
      return { ok: false, error: err.message };
    console.error("[back-in-stock] couldn't save a request", err);
    return { ok: false, error: "Couldn't save your request. Try again." };
  }
  if (
    input.marketing === true &&
    (await getBackInStockSettings()).offerMarketing
  ) {
    await subscribeEmail(email, "form", { formSource: "back_in_stock" }).catch(
      (err) => console.error("[back-in-stock] couldn't subscribe", err)
    );
  }
  return { ok: true };
}
