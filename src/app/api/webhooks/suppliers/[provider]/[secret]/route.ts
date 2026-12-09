import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { readSupplierConnection } from "@/features/fulfillment/server/settings";
import {
  applySupplierUpdate,
  findOrderIdByExternalId,
  getSupplierOrder,
  refreshSupplierOrder,
} from "@/features/fulfillment/server/orders";
import { verifyCjSignature } from "@/features/fulfillment/providers/cj";
import { isSupplierProvider, type SupplierProvider } from "@/features/fulfillment/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = () => NextResponse.json({ error: "Not found" }, { status: 404 });

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const text = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;

/** The store order a webhook is about, from ids only; everything else is re-fetched from the supplier. */
async function orderIdFor(provider: SupplierProvider, body: Raw): Promise<string | null> {
  if (provider === "printful") {
    const order = record(record(body.data).order);
    const externalId = text(order.external_id);
    if (externalId && (await getSupplierOrder(externalId))) return externalId;
    const id = text(order.id);
    return id ? findOrderIdByExternalId("printful", id) : null;
  }
  const params = record(body.params);
  const numbers = [text(params.orderNumber), ...(Array.isArray(params.storeOrderNumbers) ? params.storeOrderNumbers.map(text) : [])];
  for (const n of numbers) if (n && (await getSupplierOrder(n))) return n;
  const cjId = text(params.cjOrderId) ?? text(params.orderId);
  return cjId ? findOrderIdByExternalId("cj", cjId) : null;
}

async function handleDelivery(provider: SupplierProvider, body: Raw): Promise<void> {
  const orderId = await orderIdFor(provider, body);
  if (!orderId) return;
  const current = await getSupplierOrder(orderId);
  if (!current || current.provider !== provider) return;
  const snapshot = await refreshSupplierOrder(current);
  if (snapshot) await applySupplierUpdate(orderId, snapshot);
}

export async function POST(request: Request, { params }: { params: Promise<{ provider: string; secret: string }> }) {
  const { provider, secret } = await params;
  if (!isSupplierProvider(provider) || !isAdminConfigured()) return NOT_FOUND();
  const connection = await readSupplierConnection();
  if (!connection || connection.provider !== provider || !sameSecret(secret, connection.webhookSecret)) return NOT_FOUND();

  const raw = await request.text();
  if (connection.provider === "cj" && !verifyCjSignature(connection.credentials.openId, raw, request.headers.get("sign"))) {
    return NOT_FOUND();
  }
  let body: Raw;
  try {
    body = record(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (provider === "printful") {
    // Printful retries failed deliveries (1 min up to 17 h), so failures return 5xx to use that.
    try {
      await handleDelivery(provider, body);
      return NextResponse.json({ ok: true });
    } catch (err) {
      console.error("[suppliers] printful webhook failed", err);
      return NextResponse.json({ error: "Try again" }, { status: 503 });
    }
  }
  // CJ drops deliveries that take over 3 seconds and never retries, and re-fetching from it is
  // throttled to 1 call a second, so the work runs after responding; the daily sync catches failures.
  after(() => handleDelivery(provider, body).catch((err) => console.error("[suppliers] cj webhook failed", err)));
  return NextResponse.json({ code: 200, result: "success", message: "ok" });
}
