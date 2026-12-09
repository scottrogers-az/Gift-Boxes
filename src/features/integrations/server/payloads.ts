import "server-only";

import { formatMoney } from "@/lib/money";
import { getConfiguredAppUrl } from "@/features/payments/server/stripe-client";
import { getOrder } from "@/features/orders/server/repo";
import { getCustomer } from "@/features/customers/server/repo";
import { getProduct } from "@/features/products/server/repo";
import type { Order } from "@/features/orders/types";
import type { EventPayload } from "@/lib/events/types";
import type { IntegrationEventType } from "../types";

export type EventData = Record<string, unknown>;

function adminUrl(path: string): string | null {
  const base = getConfiguredAppUrl();
  return base ? `${base}/admin/${path}` : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function orderData(order: Order, emailMarketing: string | null = null): EventData {
  const address = order.shippingAddress ?? order.billingAddress;
  const name = [address?.firstName, address?.lastName].filter(Boolean).join(" ") || null;
  const money = (minor: number) => formatMoney(minor, order.currencyCode);
  return {
    id: order.id,
    name: order.name,
    orderNumber: order.orderNumber,
    email: order.email,
    phone: order.phone,
    customerName: name,
    customerId: order.customerId,
    // The customer's email marketing consent, so a receiving CRM can respect it. Null for an order with no customer record.
    emailMarketing,
    currency: order.currencyCode,
    total: order.totals.total,
    totalFormatted: money(order.totals.total),
    subtotal: order.totals.subtotal,
    shipping: order.totals.shipping,
    tax: order.totals.tax,
    discounts: order.totals.discounts,
    refunded: order.totals.refunded,
    financialStatus: order.financialStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    lineItems: order.lineItems.map((l) => ({
      title: l.title,
      variantTitle: l.variantTitle,
      sku: l.sku,
      quantity: l.quantity,
      price: l.price,
      productId: l.productId,
      variantId: l.variantId,
    })),
    shippingAddress: address
      ? { city: address.city, province: address.province, country: address.country, countryCode: address.countryCode }
      : null,
    testMode: order.livemode === false,
    createdAt: order.createdAt,
    adminUrl: adminUrl(`orders/${order.id}`),
  };
}

/** The event's record, re-read so receivers get current details rather than just ids. Null when it's gone. */
export async function buildEventData(type: IntegrationEventType, payload: EventPayload): Promise<EventData | null> {
  if (type.startsWith("order.")) {
    const id = str(payload.orderId);
    const order = id ? await getOrder(id) : null;
    if (!order) return null;
    const customer = order.customerId ? await getCustomer(order.customerId).catch(() => null) : null;
    const data = orderData(order, customer?.emailMarketingConsent.state ?? null);
    if (type === "order.refunded" && typeof payload.amount === "number") {
      data.refundAmount = payload.amount;
      data.refundAmountFormatted = formatMoney(payload.amount, order.currencyCode);
    }
    if (type === "order.fulfilled") {
      const f = order.fulfillments.find((x) => x.id === payload.fulfillmentId) ?? order.fulfillments.at(-1);
      data.fulfillment = f
        ? { id: f.id, trackingCompany: f.trackingCompany, trackingNumber: f.trackingNumber, trackingUrl: f.trackingUrl }
        : null;
    }
    if (type === "order.cancelled") data.cancelReason = str(payload.reason) ?? order.cancelReason;
    return data;
  }

  if (type === "customer.created") {
    const id = str(payload.customerId);
    const c = id ? await getCustomer(id) : null;
    if (!c) return null;
    return {
      id: c.id,
      email: c.email,
      firstName: c.firstName,
      lastName: c.lastName,
      phone: c.phone,
      emailMarketing: c.emailMarketingConsent.state,
      hasAccount: Boolean(c.uid),
      // True when the customer came from a test-mode checkout, so receivers can skip them like test orders.
      testMode: payload.testMode === true,
      createdAt: c.createdAt,
      adminUrl: adminUrl(`customers/${c.id}`),
    };
  }

  const productId = str(payload.productId);
  if (!productId) return null;
  const product = await getProduct(productId);

  if (type === "product.updated") {
    return {
      id: productId,
      action: str(payload.action),
      title: product?.title ?? null,
      handle: product?.handle ?? null,
      status: product?.status ?? null,
      adminUrl: product ? adminUrl(`products/${productId}`) : null,
    };
  }

  const variant = product?.variants.find((v) => v.id === payload.variantId);
  return {
    productId,
    productTitle: product?.title ?? null,
    variantId: str(payload.variantId),
    variantTitle: variant && variant.optionValues.length > 0 ? variant.title : null,
    sku: variant?.sku ?? null,
    available: typeof payload.available === "number" ? payload.available : null,
    delta: typeof payload.delta === "number" ? payload.delta : null,
    reason: str(payload.reason),
    adminUrl: product ? adminUrl(`products/${productId}`) : null,
  };
}

/** What a test send carries: a made-up paid order. */
export function sampleOrderData(): EventData {
  return {
    id: "test-order",
    name: "#1001",
    orderNumber: 1001,
    email: "jane@example.com",
    phone: null,
    customerName: "Jane Doe",
    customerId: null,
    emailMarketing: "subscribed",
    currency: "USD",
    total: 12900,
    totalFormatted: formatMoney(12900, "USD"),
    subtotal: 11900,
    shipping: 1000,
    tax: 0,
    discounts: 0,
    refunded: 0,
    financialStatus: "paid",
    fulfillmentStatus: "unfulfilled",
    lineItems: [{ title: "Sample product", variantTitle: "Blue", sku: "SAMPLE-1", quantity: 1, price: 11900, productId: null, variantId: null }],
    shippingAddress: { city: "Sydney", province: "NSW", country: "Australia", countryCode: "AU" },
    testMode: true,
    createdAt: new Date().toISOString(),
    adminUrl: adminUrl("orders"),
  };
}
