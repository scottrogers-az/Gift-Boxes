import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  getStoreStripe,
  getStoreWebhookSecret,
} from "@/features/payments/server/stripe-client";
import {
  markCheckoutSessionPaid,
  processCheckoutSession,
} from "@/features/orders/server/checkout-completed";
import { voidFailedCheckoutSession } from "@/features/orders/server/payment-failed";
import { flagDisputedOrder, reverseFailedRefund, syncChargeRefunds } from "@/features/orders/server/refunds";
import { scheduleAbandonedCheckout } from "@/features/email/server/automations";

export const dynamic = "force-dynamic";

async function handle(stripe: Stripe, event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      await processCheckoutSession(stripe, event.data.object.id);
      break;
    case "checkout.session.async_payment_succeeded":
      await markCheckoutSessionPaid(stripe, event.data.object.id);
      break;
    case "checkout.session.async_payment_failed":
      await voidFailedCheckoutSession(stripe, event.data.object.id);
      break;
    case "checkout.session.expired":
      await scheduleAbandonedCheckout(event.data.object);
      break;
    case "charge.refunded":
      await syncChargeRefunds(stripe, event.data.object);
      break;
    case "refund.failed":
      await reverseFailedRefund(stripe, event.data.object);
      break;
    case "charge.dispute.created":
      await flagDisputedOrder(stripe, event.data.object);
      break;
    default:
      break;
  }
}

export async function POST(request: Request) {
  const [stripe, webhookSecret] = await Promise.all([getStoreStripe(), getStoreWebhookSecret()]);
  if (!stripe || !webhookSecret) {
    console.error("Stripe webhook received but no Stripe connection is set up (Settings → Payments).");
    return NextResponse.json({ error: "Stripe is not configured on the server." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch (err) {
    console.error("Stripe webhook signature verification failed", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Every handler is idempotent, so a 500 here lets Stripe retry safely.
  try {
    await handle(stripe, event);
  } catch (err) {
    console.error(`Stripe webhook ${event.type} (${event.id}) failed`, err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
