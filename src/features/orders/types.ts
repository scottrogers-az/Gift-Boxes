import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime, MailingAddress } from "@/features/shared/types";
import type { DiscountValueType } from "@/features/discounts/types";
import type { TaxLine } from "@/features/taxes/types";

export type OrderFinancialStatus =
  | "pending"
  | "authorized"
  | "paid"
  | "partially_paid"
  | "partially_refunded"
  | "refunded"
  | "voided";

export type OrderFulfillmentStatus = "unfulfilled" | "partial" | "fulfilled" | "restocked";

export interface OrderLineItem {
  id: string;
  productId: string | null;
  variantId: string | null;
  title: string;
  variantTitle: string | null;
  sku: string | null;
  quantity: number;
  fulfillableQuantity: number;
  price: MinorUnits;
  totalDiscount: MinorUnits;
  requiresShipping: boolean;
  imageSrc: string | null;
  /** Set when a quantity break lowered `price` (Not Plugins → Quantity breaks). */
  quantityBreak?: { percentOff: number; originalPrice: MinorUnits } | null;
}

export interface ShippingLine {
  id: string;
  title: string;
  code: string | null;
  rateId: string | null;
  price: MinorUnits;
}

export interface DiscountApplication {
  type: "discount_code" | "automatic" | "manual";
  code: string | null;
  title: string;
  valueType: DiscountValueType;
  value: number;
  targetType: "line_item" | "shipping_line";
  allocationMethod: "across" | "each";
  amount: MinorUnits;
}

export interface OrderTotals {
  subtotal: MinorUnits;
  discounts: MinorUnits;
  shipping: MinorUnits;
  tax: MinorUnits;
  total: MinorUnits;
  refunded: MinorUnits;
}

export interface Fulfillment {
  id: string;
  status: "success" | "cancelled";
  lineItems: { lineItemId: string; quantity: number }[];
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  createdAt: IsoDateTime;
}

export interface Refund {
  id: string;
  amount: MinorUnits;
  note: string | null;
  lineItems: { lineItemId: string; quantity: number; restock: boolean }[];
  stripeRefundId: string | null;
  paypalRefundId?: string | null;
  createdAt: IsoDateTime;
}

export type OrderTimelineEventType =
  | "placed"
  | "paid"
  | "fulfilled"
  | "refunded"
  | "cancelled"
  | "email_sent"
  | "disputed"
  | "inventory"
  | "supplier"
  | "note";

export interface OrderTimelineEvent {
  id: string;
  type: OrderTimelineEventType;
  message: string;
  actor: "system" | "staff" | "customer";
  createdAt: IsoDateTime;
}

export interface Order {
  id: string;
  /** Display name with the store prefix, e.g. "#1001". */
  name: string;
  orderNumber: number;
  email: string | null;
  phone: string | null;
  customerId: string | null;
  /** Firebase uid of the buyer when they checked out signed in. */
  uid: string | null;
  /** Secret for the order status link sent to the buyer (`/orders/{id}?key=`). */
  statusToken: string;
  buyerAcceptsMarketing: boolean;
  currencyCode: string;
  financialStatus: OrderFinancialStatus;
  fulfillmentStatus: OrderFulfillmentStatus;
  lineItems: OrderLineItem[];
  shippingLines: ShippingLine[];
  discountApplications: DiscountApplication[];
  taxLines: TaxLine[];
  totals: OrderTotals;
  shippingAddress: MailingAddress | null;
  billingAddress: MailingAddress | null;
  fulfillments: Fulfillment[];
  refunds: Refund[];
  timeline: OrderTimelineEvent[];
  note: string | null;
  tags: string[];
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  /** Absent on orders placed before PayPal existed: those were all Stripe. */
  paymentGateway?: "stripe" | "paypal";
  paypalOrderId?: string | null;
  paypalCaptureId?: string | null;
  /** Whether a real payment was taken (not Stripe test mode or the PayPal sandbox); absent on older orders. */
  livemode?: boolean;
  cancelledAt: IsoDateTime | null;
  cancelReason: string | null;
  processedAt: IsoDateTime;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
