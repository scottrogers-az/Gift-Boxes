import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime } from "@/features/shared/types";
import type { DiscountValueType } from "@/features/discounts/types";
import type { CheckoutLine } from "@/features/checkout/lines";
import type { MarketingAttribution } from "@/features/email/attribution";

export const DEMO_CHECKOUT_MESSAGE = "Checkout is turned off in this demo store.";

export interface CheckoutDiscount {
  discountId: string;
  code: string;
  title: string;
  valueType: DiscountValueType;
  value: number;
  /** Server-computed amount at checkout start; the order records what Stripe actually took off. */
  amount: MinorUnits;
}

/**
 * Server-side record of what a Stripe Checkout Session was created for. The session carries
 * only `metadata.checkoutId`; the webhook builds the order from this snapshot plus Stripe's
 * charged totals, never from client data or metadata amounts.
 */
export interface Checkout {
  id: string;
  status: "open" | "completed";
  lines: CheckoutLine[];
  subtotal: MinorUnits;
  currencyCode: string;
  discount: CheckoutDiscount | null;
  uid: string | null;
  email: string | null;
  /** The cart's "Email me with news and offers" checkbox (absent on older checkouts). */
  acceptsMarketing?: boolean;
  /** Set when the shopper started a newer checkout; a replaced checkout isn't "abandoned". */
  supersededAt?: IsoDateTime | null;
  /** The marketing email clicked within the last 7 days, if any. */
  marketing?: MarketingAttribution | null;
  /** The payment gateway the checkout was opened for (absent on older checkouts: Stripe). */
  gateway?: "stripe" | "paypal";
  stripeSessionId: string | null;
  paypalOrderId?: string | null;
  /** PayPal only: the country and rate the shopper picked before paying (Stripe collects these itself). */
  shipping?: CheckoutShipping | null;
  orderId: string | null;
  createdAt: IsoDateTime;
  completedAt: IsoDateTime | null;
}

export interface CheckoutShipping {
  countryCode: string;
  zoneId: string;
  rateId: string;
  title: string;
  price: MinorUnits;
}

export type StartCheckoutErrorCode =
  | "empty_cart"
  | "payments_unavailable"
  | "sign_in_required"
  | "line_issues"
  | "discount"
  | "no_shipping"
  | "failed";

export type StartCheckoutResult =
  | { ok: true; url: string }
  | {
      ok: false;
      code: StartCheckoutErrorCode;
      error: string;
      /** One message per cart line that can't be bought as is. */
      lineErrors?: { productId: string; variantId: string; message: string; available: number | null }[];
    };
