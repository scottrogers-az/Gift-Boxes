import "server-only";

import { randomBytes } from "node:crypto";
import type Stripe from "stripe";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getStoreStripe } from "@/features/payments/server/stripe-client";
import { emitEvent } from "@/lib/events/emit";
import { formatMoney } from "@/lib/money";
import type { MailingAddress } from "@/features/shared/types";
import { newId } from "@/features/products/handle";
import { countryName } from "@/features/shipping/countries";
import { zoneCoversCountry } from "@/features/shipping/rates";
import type { ShippingZone } from "@/features/shipping/types";
import { getShippingSettings, getStoreSettings } from "@/features/settings/server/loaders";
import { checkoutsCol, getCheckout } from "@/features/checkout/server/checkouts";
import type { Checkout } from "@/features/checkout/types";
import { customerIdForEmail, upsertCustomerForOrderInTransaction } from "@/features/customers/server/repo";
import {
  getDiscountByPromotionCodeId,
  recordDiscountUsageInTransaction,
} from "@/features/discounts/server/repo";
import { deactivatePromotionCode } from "@/features/discounts/server/stripe-sync";
import {
  applyInventoryDeltasInTransaction,
  recordInventoryAdjustments,
} from "@/features/inventory/server/adjust";
import { FIRST_ORDER_NUMBER, formatOrderName } from "@/features/orders/order-name";
import type { DiscountApplication, Order, OrderTimelineEvent, ShippingLine } from "@/features/orders/types";
import {
  getOrder,
  orderFromDoc,
  ordersCol,
  timelineEvent,
  type OrderSideEffects,
  type OrderStorage,
} from "@/features/orders/server/repo";
import { sendOrderConfirmation } from "@/features/orders/server/notify";
import { writeSalesPopEntry } from "@/features/orders/server/sales-pop-feed";
import { recordSupplierOrder } from "@/features/fulfillment/server/orders";
import { subscribeEmail } from "@/features/marketing/server/subscribe";
import { releaseDiscountHoldInTransaction, releaseStockHoldsInTransaction } from "@/features/checkout/server/holds";

const SESSION_EXPAND = ["total_details.breakdown", "shipping_cost.shipping_rate"];
const ORDER_COUNTER = () => getAdminDb().collection("counters").doc("orders");
export { SHIPPING_REVIEW_TAG } from "@/features/orders/constants";
import { SHIPPING_REVIEW_TAG } from "@/features/orders/constants";

export function splitName(full: string | null | undefined): { firstName: string | null; lastName: string | null } {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: null, lastName: null };
  return { firstName: parts[0], lastName: parts.length > 1 ? parts.slice(1).join(" ") : null };
}

function toMailingAddress(address: Stripe.Address | null | undefined, name: string | null | undefined, phone: string | null): MailingAddress | null {
  if (!address) return null;
  const { firstName, lastName } = splitName(name);
  return {
    firstName,
    lastName,
    company: null,
    address1: address.line1 ?? null,
    address2: address.line2 ?? null,
    city: address.city ?? null,
    province: address.state ?? null,
    provinceCode: address.state ?? null,
    country: address.country ? countryName(address.country) : null,
    countryCode: address.country ?? null,
    zip: address.postal_code ?? null,
    phone,
  };
}

function shippingRateOf(session: Stripe.Checkout.Session): Stripe.ShippingRate | null {
  const rate = session.shipping_cost?.shipping_rate;
  return rate && typeof rate === "object" ? rate : null;
}

async function discountApplications(
  session: Stripe.Checkout.Session,
  checkout: Checkout,
): Promise<{ applications: DiscountApplication[]; discountIds: string[] }> {
  const total = session.total_details?.amount_discount ?? 0;
  if (total <= 0) return { applications: [], discountIds: [] };
  if (checkout.discount) {
    const d = checkout.discount;
    return {
      applications: [
        {
          type: "discount_code",
          code: d.code,
          title: d.title,
          valueType: d.valueType,
          value: d.value,
          targetType: "line_item",
          allocationMethod: "across",
          amount: total,
        },
      ],
      discountIds: [d.discountId],
    };
  }
  // Entered in Stripe's own promo code box.
  const applications: DiscountApplication[] = [];
  const discountIds: string[] = [];
  for (const entry of session.total_details?.breakdown?.discounts ?? []) {
    const promo = entry.discount.promotion_code;
    const promoId = typeof promo === "string" ? promo : promo?.id;
    const native = promoId ? await getDiscountByPromotionCodeId(promoId) : null;
    const coupon = entry.discount.source?.coupon;
    const couponObj = coupon && typeof coupon === "object" ? coupon : null;
    if (native) discountIds.push(native.id);
    applications.push({
      type: "discount_code",
      code: native?.code ?? (typeof promo === "object" ? promo?.code ?? null : null),
      title: native?.title ?? couponObj?.name ?? "Discount",
      valueType: native?.valueType ?? (couponObj?.percent_off ? "percentage" : "fixed_amount"),
      value: native?.value ?? couponObj?.percent_off ?? couponObj?.amount_off ?? entry.amount,
      targetType: "line_item",
      allocationMethod: "across",
      amount: entry.amount,
    });
  }
  return { applications, discountIds };
}

export type OrderDraft = Omit<Order, "id" | "name" | "orderNumber">;

async function buildOrderDraft(
  session: Stripe.Checkout.Session,
  checkout: Checkout,
  zones: ShippingZone[],
  stripeLines: Stripe.LineItem[],
): Promise<{ draft: OrderDraft; discountIds: string[] }> {
  const now = new Date().toISOString();
  const details = session.customer_details;
  const shippingDetails = session.collected_information?.shipping_details ?? null;
  const phone = details?.phone ?? null;
  const email = details?.email ?? checkout.email;
  const currencyCode = (session.currency ?? checkout.currencyCode).toUpperCase();
  const paid = session.payment_status !== "unpaid";
  const shippingAddress = toMailingAddress(shippingDetails?.address, shippingDetails?.name ?? details?.name, phone);
  const billingAddress = toMailingAddress(details?.address, details?.name, phone);

  const lineItems = checkout.lines.map((l, i) => ({
    id: newId(),
    productId: l.productId,
    variantId: l.variantId,
    title: l.title,
    variantTitle: l.variantTitle,
    sku: l.sku,
    quantity: l.quantity,
    fulfillableQuantity: l.quantity,
    price: l.price,
    totalDiscount: stripeLines[i]?.quantity === l.quantity ? stripeLines[i].amount_discount : 0,
    requiresShipping: l.requiresShipping,
    imageSrc: l.imageSrc,
    quantityBreak:
      l.quantityBreakPercent && l.compareAtPrice ? { percentOff: l.quantityBreakPercent, originalPrice: l.compareAtPrice } : null,
  }));

  const rate = shippingRateOf(session);
  const shippingLines: ShippingLine[] = session.shipping_cost
    ? [
        {
          id: newId(),
          title: rate?.display_name ?? "Shipping",
          code: rate?.metadata?.rateId ?? null,
          rateId: rate?.id ?? (typeof session.shipping_cost.shipping_rate === "string" ? session.shipping_cost.shipping_rate : null),
          price: session.shipping_cost.amount_subtotal,
        },
      ]
    : [];

  const { applications, discountIds } = await discountApplications(session, checkout);
  const totals = session.total_details;
  const timeline: OrderTimelineEvent[] = [
    timelineEvent("placed", "Order was placed.", "customer"),
    paid
      ? timelineEvent("paid", `A payment of ${formatMoney(session.amount_total ?? 0, currencyCode)} was processed.`)
      : timelineEvent("note", "Payment is pending. The order will be marked paid when the payment clears."),
  ];
  const tags: string[] = [];
  const zoneId = rate?.metadata?.zoneId;
  if (zoneId && !zoneCoversCountry(zones, zoneId, shippingAddress?.countryCode ?? null)) {
    tags.push(SHIPPING_REVIEW_TAG);
    timeline.push(
      timelineEvent("note", `The customer chose "${rate?.display_name}", which doesn't cover ${shippingAddress?.country}. Check the shipping charge.`),
    );
  }

  return {
    discountIds,
    draft: {
      email,
      phone,
      customerId: email ? customerIdForEmail(email) : null,
      uid: checkout.uid,
      statusToken: randomBytes(16).toString("hex"),
      buyerAcceptsMarketing: checkout.acceptsMarketing === true || session.consent?.promotions === "opt_in",
      currencyCode,
      financialStatus: paid ? "paid" : "pending",
      fulfillmentStatus: "unfulfilled",
      lineItems,
      shippingLines,
      discountApplications: applications,
      taxLines: (totals?.breakdown?.taxes ?? []).map((t) => ({
        title: t.rate.display_name + (t.rate.jurisdiction ? ` (${t.rate.jurisdiction})` : ""),
        rate: (t.rate.effective_percentage ?? t.rate.percentage ?? 0) / 100,
        amount: t.amount,
      })),
      totals: {
        subtotal: session.amount_subtotal ?? checkout.subtotal,
        discounts: totals?.amount_discount ?? 0,
        shipping: totals?.amount_shipping ?? 0,
        tax: totals?.amount_tax ?? 0,
        total: session.amount_total ?? 0,
        refunded: 0,
      },
      shippingAddress,
      billingAddress,
      fulfillments: [],
      refunds: [],
      timeline,
      note: null,
      tags,
      stripeCheckoutSessionId: session.id,
      paymentGateway: "stripe",
      livemode: session.livemode,
      stripePaymentIntentId:
        typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null),
      cancelledAt: null,
      cancelReason: null,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  };
}

const PENDING_EFFECTS: OrderSideEffects = {
  inventory: false,
  customer: false,
  discount: false,
  confirmation: false,
  paid: false,
  supplier: false,
};

/** Creates the order for a checkout exactly once: the order id is the checkout id. */
async function ensureOrder(stripe: Stripe, session: Stripe.Checkout.Session, checkout: Checkout): Promise<Order> {
  const existing = await getOrder(checkout.id);
  if (existing) return existing;

  // An expanded `line_items` stops at 10 entries; carts can hold up to 50 lines.
  const [store, shipping, stripeLines] = await Promise.all([
    getStoreSettings(),
    getShippingSettings(),
    stripe.checkout.sessions.listLineItems(session.id, { limit: 100 }),
  ]);
  const { draft, discountIds } = await buildOrderDraft(session, checkout, shipping.zones, stripeLines.data);
  return insertOrder(checkout, draft, discountIds, store);
}

/** Inserts the order for a checkout once (the order id is the checkout id) with the next order number. */
export async function insertOrder(
  checkout: Checkout,
  draft: OrderDraft,
  discountIds: string[],
  store?: Awaited<ReturnType<typeof getStoreSettings>>,
): Promise<Order> {
  store ??= await getStoreSettings();
  const ref = ordersCol().doc(checkout.id);
  const { order, created } = await getAdminDb().runTransaction(async (tx) => {
    const [snap, counter] = await tx.getAll(ref, ORDER_COUNTER());
    if (snap.exists) return { order: orderFromDoc(snap)!, created: false };
    const orderNumber = Math.max(FIRST_ORDER_NUMBER, Number(counter.data()?.next) || 0);
    const data: Omit<Order, "id"> = {
      ...draft,
      orderNumber,
      name: formatOrderName(orderNumber, store.orderIdPrefix, store.orderIdSuffix),
    };
    const order: Order = { ...data, id: checkout.id };
    const storage: OrderStorage = {
      sideEffects: PENDING_EFFECTS,
      discountIds,
      inventoryRestocked: false,
      marketing: checkout.marketing ?? null,
    };
    tx.set(ORDER_COUNTER(), { next: orderNumber + 1 }, { merge: true });
    tx.set(ref, { ...data, ...storage });
    tx.update(checkoutsCol().doc(checkout.id), {
      status: "completed",
      orderId: checkout.id,
      completedAt: order.createdAt,
    });
    return { order, created: true };
  });
  if (created) {
    await emitEvent("order.created", {
      orderId: order.id,
      name: order.name,
      total: order.totals.total,
      currencyCode: order.currencyCode,
    });
  }
  return order;
}

async function readEffects(tx: Transaction, orderId: string) {
  const snap = await tx.get(ordersCol().doc(orderId));
  return (snap.data() as Partial<OrderStorage> | undefined)?.sideEffects ?? null;
}

/** Flips a one-shot step's flag; true only for the one caller that flipped it. */
async function claimEffect(orderId: string, key: "confirmation" | "paid" | "supplier"): Promise<boolean> {
  return getAdminDb().runTransaction(async (tx) => {
    if ((await readEffects(tx, orderId))?.[key]) return false;
    tx.update(ordersCol().doc(orderId), { [`sideEffects.${key}`]: true });
    return true;
  });
}

/**
 * Finishes an order's follow-up work. Each step marks itself done in a transaction, so the
 * webhook and the thank-you page can race, and a retry after a crash resumes where it stopped,
 * without repeating stock, customer or discount updates or sending an email twice.
 */
export async function runOrderSideEffects(orderId: string): Promise<void> {
  const db = getAdminDb();
  const ref = ordersCol().doc(orderId);
  const snap = await ref.get();
  const order = orderFromDoc(snap);
  const storage = snap.data() as Partial<OrderStorage> | undefined;
  if (!order || !storage?.sideEffects) return;
  const fx = storage.sideEffects;

  if (!fx.inventory) {
    const applied = await db.runTransaction(async (tx) => {
      if ((await readEffects(tx, orderId))?.inventory) return null;
      const deltas = order.lineItems
        .filter((l) => l.productId && l.variantId)
        .map((l) => ({ productId: l.productId!, variantId: l.variantId!, delta: -l.quantity }));
      const result = await applyInventoryDeltasInTransaction(tx, deltas, "sold", orderId);
      // The order id is the checkout id: the checkout's stock hold becomes this sale.
      releaseStockHoldsInTransaction(tx, orderId, deltas.map((d) => d.productId));
      const oversold = result.filter((a) => a.oversold);
      tx.update(ref, {
        "sideEffects.inventory": true,
        ...(oversold.length
          ? {
              timeline: FieldValue.arrayUnion(
                timelineEvent("inventory", `${oversold.length === 1 ? "An item was" : `${oversold.length} items were`} oversold; stock is now below zero.`),
              ),
            }
          : {}),
      });
      return result;
    });
    if (applied) await recordInventoryAdjustments(applied);
  }

  if (!fx.customer) {
    const result = await db.runTransaction(async (tx) => {
      if ((await readEffects(tx, orderId))?.customer) return null;
      let isNew = false;
      if (order.email) {
        const address = order.shippingAddress ?? order.billingAddress;
        const result = await upsertCustomerForOrderInTransaction(tx, {
          email: order.email,
          firstName: address?.firstName ?? null,
          lastName: address?.lastName ?? null,
          phone: order.phone,
          uid: order.uid,
          address: order.shippingAddress,
          orderId: order.id,
          orderTotal: order.totals.total,
        });
        isNew = result.created;
      }
      tx.update(ref, { "sideEffects.customer": true });
      return { isNew };
    });
    if (result?.isNew && order.customerId) await emitEvent("customer.created", { customerId: order.customerId, testMode: order.livemode === false });
    // The checkout box follows the same rules as any opt-in (double opt-in, never undoing an
    // unsubscribe without confirmation); no welcome email, as in Shopify.
    if (result && order.buyerAcceptsMarketing && order.email) {
      await subscribeEmail(order.email, "checkout", { formSource: "checkout", welcome: false }).catch((err) =>
        console.error("Checkout email opt-in failed", err),
      );
    }
  }

  if (!fx.discount) {
    const discountId = storage.discountIds?.[0];
    const used = await db.runTransaction(async (tx) => {
      if ((await readEffects(tx, orderId))?.discount) return null;
      const discount = discountId ? await recordDiscountUsageInTransaction(tx, discountId, order.email, orderId) : null;
      if (discountId) releaseDiscountHoldInTransaction(tx, orderId, discountId);
      tx.update(ref, { "sideEffects.discount": true });
      return discount;
    });
    if (used?.stripePromotionCodeId && used.usageLimit !== null && used.usageCount >= used.usageLimit) {
      const stripe = await getStoreStripe();
      if (stripe) await deactivatePromotionCode(stripe, used.stripePromotionCodeId);
    }
  }

  if (!fx.confirmation && (await claimEffect(orderId, "confirmation"))) {
    await sendOrderConfirmation(order);
  }

  if (!fx.paid && order.financialStatus === "paid" && (await claimEffect(orderId, "paid"))) {
    await emitEvent("order.paid", {
      orderId: order.id,
      name: order.name,
      total: order.totals.total,
      currencyCode: order.currencyCode,
    });
    await writeSalesPopEntry(order).catch((err) => console.error("Sales pop entry failed", err));
  }

  // Only once the payment has cleared, so a delayed payment that fails never ships. Recording is
  // idempotent, so it runs before the flag flips; an error propagates so the Stripe webhook retries.
  if (!fx.supplier && order.financialStatus === "paid") {
    await recordSupplierOrder(order);
    await claimEffect(orderId, "supplier");
  }

  // Credits the campaign the buyer clicked (gross order total, as Shopify's "sales attributed") in
  // the same transaction as the flag, so it happens exactly once.
  if (!fx.marketing && order.financialStatus === "paid") {
    const campaignId = storage.marketing?.campaignId ?? null;
    await db.runTransaction(async (tx) => {
      if ((await readEffects(tx, orderId))?.marketing) return;
      const campaignRef = campaignId ? db.collection("emailCampaigns").doc(campaignId) : null;
      if (campaignRef && (await tx.get(campaignRef)).exists) {
        tx.update(campaignRef, { "stats.orders": FieldValue.increment(1), "stats.sales": FieldValue.increment(order.totals.total) });
      }
      tx.update(ref, { "sideEffects.marketing": true });
    });
  }
}

/** Turns a completed Checkout Session into an order. Safe to call any number of times. */
export async function processCheckoutSession(stripe: Stripe, sessionId: string): Promise<Order | null> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: SESSION_EXPAND });
  if (session.mode !== "payment" || session.status !== "complete") return null;
  const checkoutId = session.metadata?.checkoutId;
  if (!checkoutId) return null;
  const checkout = await getCheckout(checkoutId);
  if (!checkout) {
    console.warn(`Checkout session ${session.id} references unknown checkout ${checkoutId}`);
    return null;
  }
  const order = await ensureOrder(stripe, session, checkout);
  await runOrderSideEffects(order.id);
  return getOrder(order.id);
}

/** checkout.session.async_payment_succeeded: a delayed payment method cleared. */
export async function markCheckoutSessionPaid(stripe: Stripe, sessionId: string): Promise<void> {
  const order = await processCheckoutSession(stripe, sessionId);
  if (order) await markPendingOrderPaid(order);
}

/** A pending payment cleared: marks the order paid once and runs the steps that wait for payment. */
export async function markPendingOrderPaid(order: Order): Promise<void> {
  if (order.financialStatus !== "pending") return;
  const ref = ordersCol().doc(order.id);
  const updated = await getAdminDb().runTransaction(async (tx) => {
    const current = orderFromDoc(await tx.get(ref));
    if (!current || current.financialStatus !== "pending") return false;
    tx.update(ref, {
      financialStatus: "paid",
      updatedAt: new Date().toISOString(),
      timeline: FieldValue.arrayUnion(
        timelineEvent("paid", `A payment of ${formatMoney(current.totals.total, current.currencyCode)} was processed.`),
      ),
    });
    return true;
  });
  if (updated) await runOrderSideEffects(order.id);
}
