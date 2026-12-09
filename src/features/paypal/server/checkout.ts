import "server-only";

import { randomBytes } from "node:crypto";
import { formatMoney } from "@/lib/money";
import { isSellerDeployment } from "@/config/landing";
import { isAdminConfigured } from "@/lib/firebase/admin";
import type { MailingAddress } from "@/features/shared/types";
import { newId } from "@/features/products/handle";
import { countryName } from "@/features/shipping/countries";
import { eligibleRates, zoneForCountry } from "@/features/shipping/rates";
import { allowedShippingCountries } from "@/features/checkout/stripe-countries";
import type { ShippingZone } from "@/features/shipping/types";
import { getShippingSettings, getStoreSettings, getTaxSettings } from "@/features/settings/server/loaders";
import { getCheckout } from "@/features/checkout/server/checkouts";
import { CHECKOUT_SESSION_MS } from "@/features/checkout/server/holds";
import type { Checkout, CheckoutShipping } from "@/features/checkout/types";
import type { CheckoutLine } from "@/features/checkout/lines";
import { customerIdForEmail } from "@/features/customers/server/repo";
import type { Order } from "@/features/orders/types";
import { getOrder as getStoreOrder, timelineEvent } from "@/features/orders/server/repo";
import {
  insertOrder,
  runOrderSideEffects,
  splitName,
  type OrderDraft,
} from "@/features/orders/server/checkout-completed";
import { PAYPAL_CURRENCIES } from "@/features/paypal/constants";
import {
  activePaypalCredentials,
  readPaypalCredentials,
  type PaypalCredentials,
} from "@/features/paypal/server/connection";
import {
  PaypalApiError,
  captureOrder,
  firstCapture,
  fromPaypalValue,
  getOrder as getPaypalOrder,
  toPaypalValue,
  type PaypalAddress,
  type PaypalOrder,
} from "@/features/paypal/server/client";

/** A store setting that keeps PayPal out of the cart even when it's switched on, or null. */
export async function paypalBlocker(): Promise<string | null> {
  const [store, taxes] = await Promise.all([getStoreSettings(), getTaxSettings()]);
  if (!PAYPAL_CURRENCIES.has(store.currencyCode)) return `PayPal doesn't take payments in ${store.currencyCode}.`;
  // PayPal can't calculate tax, and charging none would undercharge it.
  if (taxes.mode === "stripe_automatic") return "PayPal can't calculate tax while Stripe automatic tax is on (Settings → Taxes).";
  return null;
}

/** Why PayPal can't be offered right now ("off" when it isn't switched on), or null when it can. */
export async function paypalUnavailableReason(): Promise<string | null> {
  if (isSellerDeployment() || !isAdminConfigured()) return "off";
  if (!(await activePaypalCredentials())) return "off";
  return paypalBlocker();
}

export async function availablePaypalCredentials(): Promise<PaypalCredentials | null> {
  return (await paypalUnavailableReason()) ? null : activePaypalCredentials();
}

export function shippingCountries(zones: ShippingZone[]): { code: string; name: string }[] {
  return allowedShippingCountries(zones)
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The rates the zone covering `countryCode` offers for this subtotal, cheapest first. */
export function shippingOptionsFor(zones: ShippingZone[], countryCode: string, subtotal: number) {
  const zone = allowedShippingCountries(zones).includes(countryCode) ? zoneForCountry(zones, countryCode) : null;
  if (!zone) return { zone: null, options: [] };
  return {
    zone,
    options: eligibleRates(zone, subtotal)
      .sort((a, b) => a.price - b.price)
      .map(({ rate, price }) => ({ rateId: rate.id, title: rate.name, price })),
  };
}

export function lineName(line: CheckoutLine): string {
  return (
    (line.variantTitle ? `${line.title} - ${line.variantTitle}` : line.title) +
    (line.quantityBreakPercent ? ` (${line.quantityBreakPercent}% off)` : "")
  );
}

/** What the shopper pays: the snapshot's lines plus shipping, minus the discount. */
export function checkoutTotal(checkout: Pick<Checkout, "subtotal" | "discount" | "shipping">): number {
  return checkout.subtotal + (checkout.shipping?.price ?? 0) - (checkout.discount?.amount ?? 0);
}

/** Orders v2 body for a checkout: itemised, so PayPal shows the same lines, shipping and discount. */
export function paypalOrderBody(
  checkoutId: string,
  checkout: Pick<Checkout, "lines" | "subtotal" | "discount" | "shipping" | "currencyCode">,
  opts: { brandName: string; returnUrl: string; cancelUrl: string },
) {
  const currency = checkout.currencyCode;
  const money = (minor: number) => ({ currency_code: currency, value: toPaypalValue(minor, currency) });
  const needsShipping = checkout.lines.some((l) => l.requiresShipping);
  return {
    intent: "CAPTURE",
    purchase_units: [
      {
        reference_id: checkoutId,
        custom_id: checkoutId,
        amount: {
          ...money(checkoutTotal(checkout)),
          breakdown: {
            item_total: money(checkout.subtotal),
            shipping: money(checkout.shipping?.price ?? 0),
            discount: money(checkout.discount?.amount ?? 0),
          },
        },
        items: checkout.lines.map((l) => ({
          name: lineName(l).slice(0, 127),
          quantity: String(l.quantity),
          unit_amount: money(l.price),
          ...(l.sku ? { sku: l.sku.slice(0, 127) } : {}),
          category: l.requiresShipping ? "PHYSICAL_GOODS" : "DIGITAL_GOODS",
        })),
      },
    ],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: opts.brandName.slice(0, 127),
          shipping_preference: needsShipping ? "GET_FROM_FILE" : "NO_SHIPPING",
          user_action: "PAY_NOW",
          return_url: opts.returnUrl,
          cancel_url: opts.cancelUrl,
        },
      },
    },
  };
}

export function approvalUrl(order: PaypalOrder): string | null {
  return order.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href ?? null;
}

function toMailingAddress(address: PaypalAddress | undefined, name: string | undefined, phone: string | null): MailingAddress | null {
  if (!address?.country_code) return null;
  const { firstName, lastName } = splitName(name);
  return {
    firstName,
    lastName,
    company: null,
    address1: address.address_line_1 ?? null,
    address2: address.address_line_2 ?? null,
    city: address.admin_area_2 ?? null,
    province: address.admin_area_1 ?? null,
    provinceCode: address.admin_area_1 ?? null,
    country: countryName(address.country_code),
    countryCode: address.country_code,
    zip: address.postal_code ?? null,
    phone,
  };
}

function orderDraft(checkout: Checkout, paid: PaypalOrder, creds: PaypalCredentials): OrderDraft {
  const now = new Date().toISOString();
  const unit = paid.purchase_units?.[0];
  const capture = firstCapture(paid);
  const isPaid = capture?.status === "COMPLETED";
  const phone = paid.payer?.phone?.phone_number?.national_number ?? null;
  // The signed-in account wins, as on Stripe, so once-per-customer codes and customer records follow the account.
  const email = checkout.email ?? paid.payer?.email_address ?? null;
  const currencyCode = checkout.currencyCode;
  const total = fromPaypalValue(capture?.amount?.value, currencyCode) ?? checkoutTotal(checkout);
  const payerName = [paid.payer?.name?.given_name, paid.payer?.name?.surname].filter(Boolean).join(" ");
  const shippingAddress = toMailingAddress(unit?.shipping?.address, unit?.shipping?.name?.full_name ?? payerName, phone);
  const discount = checkout.discount;
  return {
    email,
    phone,
    customerId: email ? customerIdForEmail(email) : null,
    uid: checkout.uid,
    statusToken: randomBytes(16).toString("hex"),
    buyerAcceptsMarketing: checkout.acceptsMarketing === true,
    currencyCode,
    financialStatus: isPaid ? "paid" : "pending",
    fulfillmentStatus: "unfulfilled",
    lineItems: checkout.lines.map((l) => ({
      id: newId(),
      productId: l.productId,
      variantId: l.variantId,
      title: l.title,
      variantTitle: l.variantTitle,
      sku: l.sku,
      quantity: l.quantity,
      fulfillableQuantity: l.quantity,
      price: l.price,
      totalDiscount: 0,
      requiresShipping: l.requiresShipping,
      imageSrc: l.imageSrc,
      quantityBreak:
        l.quantityBreakPercent && l.compareAtPrice ? { percentOff: l.quantityBreakPercent, originalPrice: l.compareAtPrice } : null,
    })),
    shippingLines: checkout.shipping
      ? [{ id: newId(), title: checkout.shipping.title, code: checkout.shipping.rateId, rateId: null, price: checkout.shipping.price }]
      : [],
    discountApplications: discount
      ? [
          {
            type: "discount_code",
            code: discount.code,
            title: discount.title,
            valueType: discount.valueType,
            value: discount.value,
            targetType: "line_item",
            allocationMethod: "across",
            amount: discount.amount,
          },
        ]
      : [],
    taxLines: [],
    totals: {
      subtotal: checkout.subtotal,
      discounts: discount?.amount ?? 0,
      shipping: checkout.shipping?.price ?? 0,
      tax: 0,
      total,
      refunded: 0,
    },
    shippingAddress,
    billingAddress: null,
    fulfillments: [],
    refunds: [],
    timeline: [
      timelineEvent("placed", "Order was placed.", "customer"),
      isPaid
        ? timelineEvent("paid", `A payment of ${formatMoney(total, currencyCode)} was processed by PayPal.`)
        : timelineEvent("note", "PayPal is holding the payment for review. The order will be marked paid when it clears."),
    ],
    note: null,
    tags: [],
    stripeCheckoutSessionId: null,
    stripePaymentIntentId: null,
    paymentGateway: "paypal",
    paypalOrderId: paid.id,
    paypalCaptureId: capture?.id ?? null,
    livemode: creds.env === "live",
    cancelledAt: null,
    cancelReason: null,
    processedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export type PaypalCompletion =
  | { state: "order"; order: Order }
  | { state: "processing" }
  | { state: "error"; message: string };

const fail = (message: string): PaypalCompletion => ({ state: "error", message });

/** Refuses to take a payment the store can no longer honour; null when it can be captured. */
function captureBlocker(checkout: Checkout, approved: PaypalOrder, zones: ShippingZone[]): string | null {
  if (checkout.status !== "open" || checkout.supersededAt) {
    return "This checkout was replaced by a newer one, so nothing was charged. Check out again from your cart.";
  }
  if (Date.now() - Date.parse(checkout.createdAt) > CHECKOUT_SESSION_MS) {
    return "This checkout timed out before payment, so nothing was charged. Check out again from your cart.";
  }
  const amount = approved.purchase_units?.[0]?.amount;
  if (amount?.currency_code !== checkout.currencyCode || fromPaypalValue(amount.value, checkout.currencyCode) !== checkoutTotal(checkout)) {
    return "The PayPal amount doesn't match this checkout, so nothing was charged. Check out again from your cart.";
  }
  const shipping: CheckoutShipping | null | undefined = checkout.shipping;
  if (shipping) {
    const country = approved.purchase_units?.[0]?.shipping?.address?.country_code ?? null;
    if (!country) return "PayPal didn't share a shipping address, so nothing was charged. Check out again and choose an address.";
    if (!allowedShippingCountries(zones).includes(country) || zoneForCountry(zones, country)?.id !== shipping.zoneId) {
      return `The shipping you chose doesn't cover ${countryName(country)}, so nothing was charged. Check out again and pick ${countryName(country)} as the country.`;
    }
  }
  return null;
}

/**
 * Captures an approved PayPal order and turns it into a store order. Safe to call any number of times
 * (the return page and the webhook may race): the capture is idempotent on PayPal's side and the order
 * id is the checkout id.
 */
export async function completePaypalOrder(paypalOrderId: string): Promise<PaypalCompletion> {
  if (!/^[A-Z0-9]{10,40}$/.test(paypalOrderId)) return fail("We couldn't find that payment.");
  const creds = await readPaypalCredentials();
  if (!creds) return fail("PayPal isn't connected to this store any more.");

  let paypal: PaypalOrder;
  try {
    paypal = await getPaypalOrder(creds, paypalOrderId);
  } catch (err) {
    // Orders from another app or environment on the same PayPal account aren't ours to handle.
    if (err instanceof PaypalApiError && [403, 404, 422].includes(err.status)) return fail("We couldn't find that payment.");
    throw err;
  }
  const checkoutId = paypal.purchase_units?.[0]?.custom_id ?? "";
  const checkout = await getCheckout(checkoutId);
  if (!checkout || checkout.gateway !== "paypal" || checkout.paypalOrderId !== paypalOrderId) return fail("We couldn't find that payment.");

  const existing = await getStoreOrder(checkout.id);
  if (existing) {
    await runOrderSideEffects(existing.id).catch((err) => console.error("PayPal order follow-up steps failed", err));
    return { state: "order", order: (await getStoreOrder(existing.id)) ?? existing };
  }

  if (paypal.status === "APPROVED") {
    const { zones } = await getShippingSettings();
    const blocker = captureBlocker(checkout, paypal, zones);
    if (blocker) return fail(blocker);
    try {
      paypal = await captureOrder(creds, paypalOrderId);
    } catch (err) {
      if (!(err instanceof PaypalApiError && err.status === 422)) throw err;
      if (err.issue !== "ORDER_ALREADY_CAPTURED") {
        return fail(
          err.issue === "INSTRUMENT_DECLINED"
            ? "PayPal declined that payment method. Check out again and choose another way to pay."
            : "PayPal didn't take the payment, so nothing was charged. Check out again from your cart.",
        );
      }
      paypal = await getPaypalOrder(creds, paypalOrderId);
    }
  }

  if (paypal.status !== "COMPLETED") {
    return fail(paypal.status === "VOIDED" ? "This PayPal payment was cancelled." : "The payment wasn't approved in PayPal.");
  }
  const capture = firstCapture(paypal);
  if (!capture || (capture.status !== "COMPLETED" && capture.status !== "PENDING")) {
    return fail("PayPal declined the payment, so no order was placed.");
  }
  // The money is taken from here on: a failure must not tell the shopper there's no order. The webhook retries.
  let order: Order;
  try {
    order = await insertOrder(checkout, orderDraft(checkout, paypal, creds), checkout.discount ? [checkout.discount.discountId] : []);
  } catch (err) {
    console.error("Creating the PayPal order failed after capture", err);
    return { state: "processing" };
  }
  await runOrderSideEffects(order.id).catch((err) => console.error("PayPal order follow-up steps failed", err));
  return { state: "order", order: (await getStoreOrder(order.id)) ?? order };
}
