import "server-only";

import { getStoreStripe } from "@/features/payments/server/stripe-client";
import { processCheckoutSession } from "@/features/orders/server/checkout-completed";
import type { Order } from "@/features/orders/types";
import { completePaypalOrder } from "@/features/paypal/server/checkout";

export type ThankYouState =
  | { state: "order"; order: Order }
  | { state: "processing" }
  | { state: "not_found" }
  | { state: "failed"; message: string };

/** PayPal sends the shopper back with ?token={order id}; the payment is captured here (or by the webhook). */
export async function resolvePaypalThankYou(token: unknown): Promise<ThankYouState> {
  if (typeof token !== "string") return { state: "not_found" };
  try {
    const result = await completePaypalOrder(token);
    return result.state === "error" ? { state: "failed", message: result.message } : result;
  } catch (err) {
    console.error("Completing the PayPal order failed", err);
    return { state: "failed", message: "We couldn't confirm your PayPal payment. If you were charged, you'll get an order confirmation email shortly." };
  }
}

/**
 * Resolves the order behind a Checkout Session id from the success redirect. If the webhook
 * hasn't landed yet, the order is created here (the same idempotent path), so the customer
 * never sees an empty page because of webhook delay.
 */
export async function resolveThankYou(sessionId: unknown): Promise<ThankYouState> {
  if (typeof sessionId !== "string" || !/^cs_(test|live)_[A-Za-z0-9]{1,200}$/.test(sessionId)) {
    return { state: "not_found" };
  }
  const stripe = await getStoreStripe();
  if (!stripe) return { state: "not_found" };
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status !== "complete" || !session.metadata?.checkoutId) return { state: "not_found" };
    const order = await processCheckoutSession(stripe, session.id);
    return order ? { state: "order", order } : { state: "processing" };
  } catch (err) {
    console.error("Resolving the thank-you page failed", err);
    return { state: "processing" };
  }
}
