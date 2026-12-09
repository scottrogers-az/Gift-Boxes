"use server";

import Stripe from "stripe";
import { getAppUrl, getStoreStripe, getStoreWebhookSecret } from "@/features/payments/server/stripe-client";
import type { CheckoutLine } from "@/features/checkout/lines";
import { allowedShippingCountries } from "@/features/checkout/stripe-countries";
import { shippingChoices } from "@/features/shipping/rates";
import { setCheckoutSession } from "@/features/checkout/server/checkouts";
import { discountStatus, isStripeEnforceable } from "@/features/discounts/validate";
import { activateDuePromotionCodes, createCheckoutCoupon } from "@/features/discounts/server/stripe-sync";
import type { DiscountCode } from "@/features/discounts/types";
import { CHECKOUT_SESSION_MS } from "@/features/checkout/server/holds";
import {
  CHECKOUT_FAILED,
  PAYMENTS_UNAVAILABLE,
  openCheckout,
  precheck,
  prepareCheckout,
  rememberCheckout,
} from "@/features/checkout/server/prepare";
import type { CheckoutDiscount, StartCheckoutResult } from "@/features/checkout/types";

function absoluteImage(appUrl: string, src: string | null): string[] {
  if (!src) return [];
  try {
    const url = new URL(src, appUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? [url.toString()] : [];
  } catch {
    return [];
  }
}

function lineItem(
  line: CheckoutLine,
  currency: string,
  appUrl: string,
  taxBehavior: "inclusive" | "exclusive" | undefined,
): Stripe.Checkout.SessionCreateParams.LineItem {
  return {
    quantity: line.quantity,
    price_data: {
      currency,
      unit_amount: line.price,
      ...(taxBehavior ? { tax_behavior: taxBehavior } : {}),
      product_data: {
        name:
          (line.variantTitle ? `${line.title} - ${line.variantTitle}` : line.title) +
          (line.quantityBreakPercent ? ` (${line.quantityBreakPercent}% off)` : ""),
        images: absoluteImage(appUrl, line.imageSrc),
        metadata: { productId: line.productId, variantId: line.variantId },
      },
    },
  };
}

/** Starts a Stripe hosted Checkout on the store's own Stripe account for the validated cart. */
export async function startCheckoutAction(
  rawLines: unknown,
  discountCode?: unknown,
  acceptsMarketingInput?: unknown,
): Promise<StartCheckoutResult> {
  const inputs = precheck(rawLines);
  if (!Array.isArray(inputs)) return inputs;

  const [stripe, webhookSecret] = await Promise.all([getStoreStripe(), getStoreWebhookSecret()]);
  // Without the webhook, paid sessions would never become orders.
  if (!stripe || !webhookSecret) return PAYMENTS_UNAVAILABLE;

  try {
    const prepared = await prepareCheckout(inputs, discountCode);
    if (!prepared.ok) return prepared.failure;
    await activateDuePromotionCodes(stripe).catch(() => {});
    const { store, checkoutSettings, shipping, taxes, lines, currencyCode, subtotal, email, discount, discountRecord } = prepared.checkout;
    const currency = currencyCode.toLowerCase();

    const automaticTax = taxes.mode === "stripe_automatic";
    const taxBehavior = automaticTax ? (taxes.pricesIncludeTax ? "inclusive" : "exclusive") : undefined;
    let shippingParams: Partial<Stripe.Checkout.SessionCreateParams> = {};
    if (prepared.checkout.needsShipping) {
      const countries = allowedShippingCountries(shipping.zones);
      const choices = shippingChoices(shipping.zones, subtotal - (discount?.amount ?? 0), store.address.countryCode);
      if (countries.length === 0 || choices.length === 0) {
        return { ok: false, code: "no_shipping", error: "This store isn't shipping orders yet." };
      }
      shippingParams = {
        shipping_address_collection: {
          allowed_countries: countries as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[],
        },
        shipping_options: choices.map((c) => ({
          shipping_rate_data: {
            type: "fixed_amount",
            display_name: c.label.slice(0, 100),
            fixed_amount: { amount: c.price, currency },
            metadata: { zoneId: c.zoneId, rateId: c.rateId },
            ...(taxBehavior ? { tax_behavior: taxBehavior } : {}),
            ...(automaticTax && !taxes.chargeTaxOnShipping ? { tax_code: "txcd_00000000" } : {}),
          },
        })),
      };
    }

    const opened = await openCheckout(prepared.checkout, acceptsMarketingInput === true, { gateway: "stripe" });
    if (!opened.ok) return opened.failure;
    const { checkoutId, releaseHolds } = opened;

    const appUrl = await getAppUrl();
    const base: Stripe.Checkout.SessionCreateParams = {
      mode: "payment",
      client_reference_id: checkoutId,
      line_items: lines.map((l) => lineItem(l, currency, appUrl, taxBehavior)),
      ...shippingParams,
      ...(automaticTax ? { automatic_tax: { enabled: true } } : {}),
      ...(email ? { customer_email: email } : {}),
      // Stripe can only make the phone field required, so "optional" collects it too.
      phone_number_collection: {
        enabled: checkoutSettings.phoneField !== "hidden" || checkoutSettings.contactMethod === "email_or_phone",
      },
      metadata: { checkoutId },
      payment_intent_data: { metadata: { checkoutId } },
      success_url: `${appUrl}/orders/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/cart`,
      // Matches the stock and discount holds, so an abandoned checkout frees them in half an hour.
      expires_at: Math.floor((Date.now() + CHECKOUT_SESSION_MS) / 1000),
    };

    let session: Stripe.Checkout.Session;
    try {
      // Stripe's own promo code box would bypass the "doesn't combine" rule.
      const allowPromotionCodes = !prepared.checkout.hasQuantityBreak || prepared.checkout.quantityBreaks.combinesWithDiscountCodes;
      session = await createSession(stripe, base, discountRecord, discount, checkoutId, currencyCode, allowPromotionCodes);
    } catch (err) {
      await releaseHolds();
      throw err;
    }
    await setCheckoutSession(checkoutId, session.id);
    await rememberCheckout(checkoutId, appUrl);
    if (!session.url) throw new Error("Stripe returned a session without a URL");
    return { ok: true, url: session.url };
  } catch (err) {
    console.error("Starting checkout failed", err);
    return CHECKOUT_FAILED;
  }
}

async function createSession(
  stripe: Stripe,
  base: Stripe.Checkout.SessionCreateParams,
  discountRecord: DiscountCode | null,
  discount: CheckoutDiscount | null,
  checkoutId: string,
  currencyCode: string,
  allowPromotionCodes: boolean,
): Promise<Stripe.Checkout.Session> {
  if (!discountRecord || !discount) {
    return stripe.checkout.sessions.create({ ...base, allow_promotion_codes: allowPromotionCodes });
  }
  const usePromotionCode =
    discountRecord.stripePromotionCodeId &&
    isStripeEnforceable(discountRecord) &&
    discountStatus(discountRecord) === "active";
  if (usePromotionCode) {
    try {
      return await stripe.checkout.sessions.create({
        ...base,
        discounts: [{ promotion_code: discountRecord.stripePromotionCodeId! }],
      });
    } catch (err) {
      // Only a rejected promotion code falls back to a one-off coupon (a stale id after reconnecting
      // Stripe, or Stripe's count drifting from ours). That's safe because holdCheckout already enforces
      // the code's usage limit and once-per-customer rule; any other Stripe error is a real failure.
      const param = err instanceof Stripe.errors.StripeInvalidRequestError ? (err.param ?? "") : "";
      if (!param.startsWith("discounts")) throw err;
      console.warn("Promotion code rejected by Stripe, using a one-off coupon", err);
    }
  }
  const coupon = await createCheckoutCoupon(stripe, {
    discount: discountRecord,
    amount: discount.amount,
    currencyCode,
    checkoutId,
  });
  return stripe.checkout.sessions.create({ ...base, discounts: [{ coupon }] });
}
