import "server-only";

import { cookies } from "next/headers";
import { isSellerDeployment } from "@/config/landing";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getSessionUser, type SessionUser } from "@/features/staff/server/access";
import { getStoreStripe } from "@/features/payments/server/stripe-client";
import {
  getCheckoutSettings,
  getShippingSettings,
  getStoreSettings,
  getTaxSettings,
} from "@/features/settings/server/loaders";
import { getProductsByIds } from "@/features/products/server/repo";
import { getQuantityBreakSettings } from "@/features/not-plugins/server/settings";
import { applyQuantityBreaks } from "@/features/not-plugins/quantity-breaks";
import {
  describeLineIssue,
  linesSubtotal,
  parseCheckoutLines,
  validateCheckoutLines,
  type CheckoutLine,
  type CheckoutLineInput,
} from "@/features/checkout/lines";
import { MARKETING_CLICK_COOKIE, parseMarketingClick } from "@/features/email/attribution";
import { checkoutsCol, createCheckout, getCheckout, newCheckoutId } from "@/features/checkout/server/checkouts";
import { evaluateDiscount } from "@/features/discounts/validate";
import { getDiscountByCode, hasCustomerUsedDiscount } from "@/features/discounts/server/repo";
import type { DiscountCode } from "@/features/discounts/types";
import { DiscountHoldError, holdCheckout, releaseCheckoutHolds, type HoldIssue } from "@/features/checkout/server/holds";
import { readPaypalCredentials } from "@/features/paypal/server/connection";
import { PaypalApiError, getOrder as getPaypalOrder } from "@/features/paypal/server/client";
import {
  DEMO_CHECKOUT_MESSAGE,
  type Checkout,
  type CheckoutDiscount,
  type StartCheckoutResult,
} from "@/features/checkout/types";

export type CheckoutFailure = Extract<StartCheckoutResult, { ok: false }>;

export const DEMO_CHECKOUT: CheckoutFailure = { ok: false, code: "payments_unavailable", error: DEMO_CHECKOUT_MESSAGE };

export const PAYMENTS_UNAVAILABLE: CheckoutFailure = {
  ok: false,
  code: "payments_unavailable",
  error: "Payments aren't set up yet, so this store can't take orders.",
};

export const CHECKOUT_FAILED: CheckoutFailure = { ok: false, code: "failed", error: "We couldn't start checkout. Please try again." };

// The shopper's last checkout, so going back from payment and retrying doesn't leave them blocked by their own holds.
const LAST_CHECKOUT_COOKIE = "last_checkout";

/** Checks that run before any gateway is contacted. */
export function precheck(rawLines: unknown): CheckoutFailure | CheckoutLineInput[] {
  // The seller deployment's storefront is a live demo on a real payment account.
  if (isSellerDeployment()) return DEMO_CHECKOUT;
  const inputs = parseCheckoutLines(rawLines);
  if (!inputs) return { ok: false, code: "empty_cart", error: "Your cart is empty." };
  if (!isAdminConfigured()) return PAYMENTS_UNAVAILABLE;
  return inputs;
}

export interface PreparedCheckout {
  user: SessionUser | null;
  store: Awaited<ReturnType<typeof getStoreSettings>>;
  checkoutSettings: Awaited<ReturnType<typeof getCheckoutSettings>>;
  shipping: Awaited<ReturnType<typeof getShippingSettings>>;
  taxes: Awaited<ReturnType<typeof getTaxSettings>>;
  quantityBreaks: Awaited<ReturnType<typeof getQuantityBreakSettings>>;
  lines: CheckoutLine[];
  hasQuantityBreak: boolean;
  needsShipping: boolean;
  currencyCode: string;
  subtotal: number;
  email: string | null;
  discount: CheckoutDiscount | null;
  discountRecord: DiscountCode | null;
}

function lineIssues(lineErrors: NonNullable<CheckoutFailure["lineErrors"]>): CheckoutFailure {
  return {
    ok: false,
    code: "line_issues",
    error: lineErrors.length === 1 ? lineErrors[0].message : "Some items in your cart need your attention.",
    lineErrors,
  };
}

async function resolveDiscount(
  code: string,
  lines: CheckoutLine[],
  email: string | null,
): Promise<{ ok: true; discount: DiscountCode; amount: number } | { ok: false; error: string }> {
  const discount = await getDiscountByCode(code);
  if (!discount) return { ok: false, error: "Enter a valid discount code." };
  const customerHasUsed = discount.oncePerCustomer
    ? email
      ? await hasCustomerUsedDiscount(discount.id, email)
      : null
    : false;
  const result = evaluateDiscount(discount, { lines, customerHasUsed });
  return result.ok ? { ok: true, discount, amount: result.amount } : result;
}

/** Re-reads the cart from Firestore and prices it. Prices, stock and discounts are all decided here, never by the client. */
export async function prepareCheckout(
  inputs: CheckoutLineInput[],
  discountCode: unknown,
): Promise<{ ok: false; failure: CheckoutFailure } | { ok: true; checkout: PreparedCheckout }> {
  const [user, store, checkoutSettings, shipping, taxes, products, quantityBreaks] = await Promise.all([
    getSessionUser(),
    getStoreSettings(),
    getCheckoutSettings(),
    getShippingSettings(),
    getTaxSettings(),
    getProductsByIds(inputs.map((l) => l.productId)),
    getQuantityBreakSettings(),
  ]);

  if (checkoutSettings.customerAccounts === "required" && !user) {
    return { ok: false, failure: { ok: false, code: "sign_in_required", error: "Sign in to check out." } };
  }

  const validated = validateCheckoutLines(inputs, products);
  // Not Plugins → Quantity breaks lower the unit price before anything else is priced from it.
  const lines = applyQuantityBreaks(validated.lines, quantityBreaks);
  const hasQuantityBreak = lines.some((l) => l.quantityBreakPercent);
  if (validated.issues.length > 0) {
    return {
      ok: false,
      failure: lineIssues(
        validated.issues.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          message: describeLineIssue(i),
          available: i.available,
        })),
      ),
    };
  }

  const email = user?.email ?? null;
  let discount: CheckoutDiscount | null = null;
  let discountRecord: DiscountCode | null = null;
  const code = typeof discountCode === "string" ? discountCode.trim() : "";
  if (code && hasQuantityBreak && !quantityBreaks.combinesWithDiscountCodes) {
    return { ok: false, failure: { ok: false, code: "discount", error: "Discount codes can't be combined with quantity break savings." } };
  }
  if (code) {
    const resolved = await resolveDiscount(code, lines, email);
    if (!resolved.ok) return { ok: false, failure: { ok: false, code: "discount", error: resolved.error } };
    discountRecord = resolved.discount;
    discount = {
      discountId: resolved.discount.id,
      code: resolved.discount.code,
      title: resolved.discount.title,
      valueType: resolved.discount.valueType,
      value: resolved.discount.value,
      amount: resolved.amount,
    };
  }

  return {
    ok: true,
    checkout: {
      user,
      store,
      checkoutSettings,
      shipping,
      taxes,
      quantityBreaks,
      lines,
      hasQuantityBreak,
      needsShipping: lines.some((l) => l.requiresShipping),
      currencyCode: store.currencyCode,
      subtotal: linesSubtotal(lines),
      email,
      discount,
      discountRecord,
    },
  };
}

/** Firestore aborts transactions that contend too long, which happens to hold docs under a burst of checkouts. */
function isContention(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === 10 || code === "aborted" || code === "ABORTED";
}

/**
 * Ends the shopper's previous checkout so it can't also be paid, then frees its holds: an open Stripe
 * session is expired; a PayPal checkout is marked superseded, which its capture refuses.
 */
async function releasePreviousCheckout(): Promise<void> {
  const previousId = (await cookies()).get(LAST_CHECKOUT_COOKIE)?.value;
  if (!previousId || !/^[A-Za-z0-9]{1,40}$/.test(previousId)) return;
  const previous = await getCheckout(previousId);
  if (!previous || previous.status !== "open") return;
  if (previous.stripeSessionId) {
    const stripe = await getStoreStripe();
    if (!stripe) return;
    try {
      const session = await stripe.checkout.sessions.retrieve(previous.stripeSessionId);
      if (session.status === "complete") return;
      // Marked before expiring, so the expired event doesn't count it as an abandoned checkout.
      await checkoutsCol().doc(previousId).update({ supersededAt: new Date().toISOString() });
      if (session.status === "open") await stripe.checkout.sessions.expire(previous.stripeSessionId);
    } catch (err) {
      // If its state is unknown, keeping the holds is the safe side; they expire on their own.
      console.warn("Couldn't expire the previous checkout session", err);
      return;
    }
  } else if (previous.gateway === "paypal") {
    // Approved or paid in PayPal: the return page or webhook will turn it into an order, so keep its holds.
    if (previous.paypalOrderId) {
      const creds = await readPaypalCredentials();
      try {
        const status = creds ? (await getPaypalOrder(creds, previous.paypalOrderId)).status : null;
        if (status === "APPROVED" || status === "COMPLETED") return;
      } catch (err) {
        if (!(err instanceof PaypalApiError && err.status === 404)) {
          console.warn("Couldn't check the previous PayPal checkout", err);
          return;
        }
      }
    }
    await checkoutsCol().doc(previousId).update({ supersededAt: new Date().toISOString() });
  }
  await releaseCheckoutHolds(previousId, previous.lines.map((l) => l.productId), previous.discount?.discountId ?? null);
}

/**
 * Holds stock and limited discount codes for a new checkout and records its snapshot, which the
 * order is later built from. `releaseHolds` undoes the holds if the gateway call fails.
 */
export async function openCheckout(
  prepared: PreparedCheckout,
  acceptsMarketing: boolean,
  extra: Pick<Checkout, "gateway"> & Partial<Pick<Checkout, "shipping">>,
): Promise<{ ok: false; failure: CheckoutFailure } | { ok: true; checkoutId: string; releaseHolds: () => Promise<void> }> {
  const { lines, discountRecord } = prepared;
  await releasePreviousCheckout();
  const checkoutId = newCheckoutId();
  let held: HoldIssue[];
  try {
    held = await holdCheckout(checkoutId, lines, discountRecord, prepared.email);
  } catch (err) {
    if (err instanceof DiscountHoldError) return { ok: false, failure: { ok: false, code: "discount", error: err.message } };
    if (isContention(err)) {
      return {
        ok: false,
        failure: { ok: false, code: "failed", error: "Lots of shoppers are checking out right now. Please try again in a moment." },
      };
    }
    throw err;
  }
  if (held.length > 0) {
    return {
      ok: false,
      failure: lineIssues(
        held.map((issue) => {
          const title = lines.find((l) => l.productId === issue.productId && l.variantId === issue.variantId)?.title ?? "An item";
          return {
            productId: issue.productId,
            variantId: issue.variantId,
            available: issue.available,
            message:
              issue.available === 0
                ? `${title} is held in other shoppers' checkouts right now.`
                : `Only ${issue.available} of ${title} can be bought right now.`,
          };
        }),
      ),
    };
  }

  const jar = await cookies();
  await createCheckout({
    id: checkoutId,
    status: "open",
    lines,
    subtotal: prepared.subtotal,
    currencyCode: prepared.currencyCode,
    discount: prepared.discount,
    uid: prepared.user?.uid ?? null,
    email: prepared.email,
    acceptsMarketing,
    marketing: parseMarketingClick(jar.get(MARKETING_CLICK_COOKIE)?.value),
    stripeSessionId: null,
    orderId: null,
    createdAt: new Date().toISOString(),
    completedAt: null,
    ...extra,
  });
  return {
    ok: true,
    checkoutId,
    releaseHolds: () => releaseCheckoutHolds(checkoutId, lines.map((l) => l.productId), discountRecord?.id ?? null),
  };
}

export async function rememberCheckout(checkoutId: string, appUrl: string): Promise<void> {
  (await cookies()).set(LAST_CHECKOUT_COOKIE, checkoutId, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60,
  });
}
