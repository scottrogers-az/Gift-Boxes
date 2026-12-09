import { NextResponse } from "next/server";
import { readPaypalCredentials } from "@/features/paypal/server/connection";
import { fromPaypalValue, verifyWebhookSignature } from "@/features/paypal/server/client";
import { completePaypalOrder } from "@/features/paypal/server/checkout";
import { findOrderByPaypalCapture } from "@/features/orders/server/repo";
import { markPendingOrderPaid } from "@/features/orders/server/checkout-completed";
import { voidPendingOrder } from "@/features/orders/server/payment-failed";
import { flagOrderDispute, recordRefund } from "@/features/orders/server/refunds";

export const dynamic = "force-dynamic";

interface PaypalEvent {
  id?: string;
  event_type?: string;
  resource?: Record<string, unknown>;
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** The capture an event is about, found through PayPal's order id when the order isn't stored yet. */
async function orderForCapture(resource: Record<string, unknown>) {
  const captureId = str(resource.id);
  const existing = captureId ? await findOrderByPaypalCapture(captureId) : null;
  if (existing) return existing;
  const related = (resource.supplementary_data as { related_ids?: { order_id?: string } } | undefined)?.related_ids;
  const paypalOrderId = str(related?.order_id);
  if (!paypalOrderId) return null;
  return orderOrRetry(await completePaypalOrder(paypalOrderId));
}

/** Paid but the order couldn't be created yet: throwing makes PayPal deliver the event again. */
function orderOrRetry(result: Awaited<ReturnType<typeof completePaypalOrder>>) {
  if (result.state === "processing") throw new Error("PayPal order not created yet after capture");
  return result.state === "order" ? result.order : null;
}

async function handle(event: PaypalEvent): Promise<void> {
  const resource = event.resource ?? {};
  switch (event.event_type) {
    // The shopper approved but may have closed the tab before coming back: capture here instead.
    case "CHECKOUT.ORDER.APPROVED": {
      const id = str(resource.id);
      if (id) orderOrRetry(await completePaypalOrder(id));
      break;
    }
    case "PAYMENT.CAPTURE.COMPLETED": {
      const order = await orderForCapture(resource);
      if (order) await markPendingOrderPaid(order);
      break;
    }
    case "PAYMENT.CAPTURE.DENIED": {
      const order = await orderForCapture(resource);
      if (order) await voidPendingOrder(order);
      break;
    }
    case "PAYMENT.CAPTURE.REFUNDED": {
      const up = (resource.links as { rel?: string; href?: string }[] | undefined)?.find((l) => l.rel === "up")?.href;
      const captureId = up?.split("/").pop();
      const order = captureId ? await findOrderByPaypalCapture(captureId) : null;
      const refundId = str(resource.id);
      const amount = fromPaypalValue(str((resource.amount as { value?: unknown } | undefined)?.value) ?? undefined, order?.currencyCode ?? "USD");
      if (order && refundId && amount !== null) {
        await recordRefund(order.id, { paypalRefundId: refundId, amount, note: str(resource.note_to_payer) }, "system");
      }
      break;
    }
    case "CUSTOMER.DISPUTE.CREATED": {
      const transactions = (resource.disputed_transactions as { seller_transaction_id?: string }[] | undefined) ?? [];
      for (const t of transactions) {
        const order = t.seller_transaction_id ? await findOrderByPaypalCapture(t.seller_transaction_id) : null;
        if (!order) continue;
        const value = str((resource.dispute_amount as { value?: unknown } | undefined)?.value) ?? undefined;
        await flagOrderDispute(order.id, {
          id: str(resource.dispute_id) ?? event.id ?? "paypal",
          amount: fromPaypalValue(value, order.currencyCode),
          reason: str(resource.reason) ?? "not given",
          dashboard: "the PayPal Resolution Center",
        });
      }
      break;
    }
    default:
      break;
  }
}

export async function POST(request: Request) {
  const creds = await readPaypalCredentials();
  if (!creds?.webhookId) return NextResponse.json({ error: "PayPal isn't connected." }, { status: 503 });

  const raw = await request.text();
  let event: PaypalEvent;
  try {
    event = JSON.parse(raw) as PaypalEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!(await verifyWebhookSignature(creds, creds.webhookId, request.headers, raw))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Every handler is idempotent, so a 500 here lets PayPal retry safely.
  try {
    await handle(event);
  } catch (err) {
    console.error(`PayPal webhook ${event.event_type} (${event.id}) failed`, err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
