"use server";

import { formatMoney } from "@/lib/money";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import { getStoreName } from "@/features/settings/server/loaders";
import { checkoutsCol } from "@/features/checkout/server/checkouts";
import {
  CHECKOUT_FAILED,
  PAYMENTS_UNAVAILABLE,
  openCheckout,
  precheck,
  prepareCheckout,
  rememberCheckout,
} from "@/features/checkout/server/prepare";
import type { CheckoutShipping, StartCheckoutResult } from "@/features/checkout/types";
import { createOrder } from "@/features/paypal/server/client";
import {
  approvalUrl,
  availablePaypalCredentials,
  checkoutTotal,
  paypalOrderBody,
  paypalUnavailableReason,
  shippingCountries,
  shippingOptionsFor,
} from "@/features/paypal/server/checkout";

/** Public: whether the cart should offer "Pay with PayPal". */
export async function paypalAvailableAction(): Promise<boolean> {
  try {
    return (await paypalUnavailableReason()) === null;
  } catch {
    return false;
  }
}

export type PaypalShippingResult =
  | { ok: true; needsShipping: false }
  | {
      ok: true;
      needsShipping: true;
      countries: { code: string; name: string }[];
      options: { rateId: string; title: string; price: string }[];
    }
  | Extract<StartCheckoutResult, { ok: false }>;

/**
 * Public: PayPal can't recalculate shipping on its own page, so the shopper picks the country and
 * rate in the cart first. Returns the countries the store ships to and, for `countryCode`, its rates.
 */
export async function paypalShippingAction(
  rawLines: unknown,
  discountCode?: unknown,
  countryCode?: unknown,
): Promise<PaypalShippingResult> {
  const inputs = precheck(rawLines);
  if (!Array.isArray(inputs)) return inputs;
  try {
    if (!(await availablePaypalCredentials())) return PAYMENTS_UNAVAILABLE;
    const prepared = await prepareCheckout(inputs, discountCode);
    if (!prepared.ok) return prepared.failure;
    const { needsShipping, shipping, subtotal, discount, currencyCode } = prepared.checkout;
    if (!needsShipping) return { ok: true, needsShipping: false };
    const countries = shippingCountries(shipping.zones);
    if (countries.length === 0) return { ok: false, code: "no_shipping", error: "This store isn't shipping orders yet." };
    const country = typeof countryCode === "string" ? countryCode.toUpperCase() : "";
    const { options } = country ? shippingOptionsFor(shipping.zones, country, subtotal - (discount?.amount ?? 0)) : { options: [] };
    return {
      ok: true,
      needsShipping: true,
      countries,
      options: options.map((o) => ({ rateId: o.rateId, title: o.title, price: formatMoney(o.price, currencyCode) })),
    };
  } catch (err) {
    console.error("PayPal shipping options failed", err);
    return CHECKOUT_FAILED;
  }
}

/** Public: opens a checkout for the validated cart and returns PayPal's approval page. */
export async function startPaypalCheckoutAction(
  rawLines: unknown,
  discountCode?: unknown,
  acceptsMarketingInput?: unknown,
  shippingInput?: unknown,
): Promise<StartCheckoutResult> {
  const inputs = precheck(rawLines);
  if (!Array.isArray(inputs)) return inputs;
  try {
    const creds = await availablePaypalCredentials();
    if (!creds) return PAYMENTS_UNAVAILABLE;
    const prepared = await prepareCheckout(inputs, discountCode);
    if (!prepared.ok) return prepared.failure;
    const { needsShipping, shipping: settings, subtotal, discount, lines, currencyCode } = prepared.checkout;

    let shipping: CheckoutShipping | null = null;
    if (needsShipping) {
      const input = (shippingInput ?? {}) as { countryCode?: unknown; rateId?: unknown };
      const country = typeof input.countryCode === "string" ? input.countryCode.toUpperCase() : "";
      const { zone, options } = shippingOptionsFor(settings.zones, country, subtotal - (discount?.amount ?? 0));
      const choice = options.find((o) => o.rateId === input.rateId);
      if (!zone || !choice) return { ok: false, code: "no_shipping", error: "Choose where to ship and a shipping option." };
      shipping = { countryCode: country, zoneId: zone.id, rateId: choice.rateId, title: choice.title, price: choice.price };
    }
    if (checkoutTotal({ subtotal, discount, shipping }) <= 0) {
      return { ok: false, code: "failed", error: "PayPal can't take a payment of zero. Use Check out instead." };
    }

    const opened = await openCheckout(prepared.checkout, acceptsMarketingInput === true, { gateway: "paypal", shipping });
    if (!opened.ok) return opened.failure;
    const { checkoutId, releaseHolds } = opened;

    const [appUrl, brandName] = await Promise.all([getAppUrl(), getStoreName()]);
    let url: string | null;
    try {
      const order = await createOrder(
        creds,
        paypalOrderBody(checkoutId, { lines, subtotal, discount, shipping, currencyCode }, {
          brandName,
          // PayPal appends ?token={order id}&PayerID=… to this.
          returnUrl: `${appUrl}/orders/thank-you?gateway=paypal`,
          cancelUrl: `${appUrl}/cart`,
        }),
        `order-${checkoutId}`,
      );
      url = approvalUrl(order);
      if (!url) throw new Error("PayPal returned an order without an approval link");
      await checkoutsCol().doc(checkoutId).update({ paypalOrderId: order.id });
    } catch (err) {
      await releaseHolds();
      throw err;
    }
    await rememberCheckout(checkoutId, appUrl);
    return { ok: true, url };
  } catch (err) {
    console.error("Starting PayPal checkout failed", err);
    return CHECKOUT_FAILED;
  }
}
