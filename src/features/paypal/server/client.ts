import "server-only";

import { currencyExponent, type MinorUnits } from "@/lib/money";
import type { PaypalEnv } from "@/features/paypal/constants";
import type { PaypalCredentials } from "@/features/paypal/server/connection";

// PayPal REST (Orders v2, refunds, webhooks) on the store's own PayPal account. Plain fetch: a few small
// calls don't justify the SDK. Amounts always come from the server, never the client.

export class PaypalApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issue: string | null = null,
  ) {
    super(message);
  }
}

type Creds = Pick<PaypalCredentials, "clientId" | "clientSecret" | "env">;

const baseUrl = (env: PaypalEnv) => (env === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com");

const tokens = new Map<string, { value: string; expiresAtMs: number }>();

async function fetchToken(creds: Creds): Promise<{ token: string; expiresIn: number }> {
  const res = await fetch(`${baseUrl(creds.env)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) throw new PaypalApiError(`PayPal sign-in failed (${res.status}).`, res.status);
  return { token: json.access_token, expiresIn: json.expires_in ?? 3600 };
}

async function accessToken(creds: Creds): Promise<string> {
  const key = `${creds.env}:${creds.clientId}:${creds.clientSecret.slice(-6)}`;
  const hit = tokens.get(key);
  if (hit && hit.expiresAtMs > Date.now()) return hit.value;
  const { token, expiresIn } = await fetchToken(creds);
  tokens.set(key, { value: token, expiresAtMs: Date.now() + Math.max(60, expiresIn - 60) * 1000 });
  return token;
}

/** Finds which PayPal environment the credentials belong to (live first). Null when neither accepts them. */
export async function detectEnv(clientId: string, clientSecret: string): Promise<PaypalEnv | null> {
  for (const env of ["live", "sandbox"] as const) {
    try {
      await fetchToken({ clientId, clientSecret, env });
      return env;
    } catch (err) {
      if (!(err instanceof PaypalApiError) || err.status !== 401) throw err;
    }
  }
  return null;
}

async function api<T>(
  creds: Creds,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
  rawBody?: string,
): Promise<T> {
  const res = await fetch(`${baseUrl(creds.env)}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(creds)}`, "Content-Type": "application/json", ...headers },
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 204) return {} as T;
  const json = (await res.json().catch(() => ({}))) as T & { name?: string; details?: { issue?: string }[] };
  if (!res.ok) {
    const issue = json.details?.[0]?.issue ?? json.name ?? null;
    throw new PaypalApiError(`PayPal ${method} ${path.split("?")[0]}: ${res.status} ${issue ?? ""}`.trim(), res.status, issue);
  }
  return json;
}

/** PayPal amounts are decimal strings in the currency's major unit. */
export function toPaypalValue(minor: MinorUnits, currencyCode: string): string {
  const exp = currencyExponent(currencyCode);
  return (minor / 10 ** exp).toFixed(exp);
}

export function fromPaypalValue(value: string | undefined, currencyCode: string): MinorUnits | null {
  const n = Number(value);
  return value !== undefined && Number.isFinite(n) ? Math.round(n * 10 ** currencyExponent(currencyCode)) : null;
}

export interface PaypalMoney {
  currency_code: string;
  value: string;
}

export interface PaypalAddress {
  address_line_1?: string;
  address_line_2?: string;
  admin_area_1?: string;
  admin_area_2?: string;
  postal_code?: string;
  country_code?: string;
}

export interface PaypalCapture {
  id: string;
  status: "COMPLETED" | "PENDING" | "DECLINED" | "REFUNDED" | "PARTIALLY_REFUNDED" | "FAILED";
  amount?: PaypalMoney;
}

export interface PaypalOrder {
  id: string;
  status: "CREATED" | "SAVED" | "APPROVED" | "VOIDED" | "COMPLETED" | "PAYER_ACTION_REQUIRED";
  purchase_units?: {
    custom_id?: string;
    amount?: PaypalMoney;
    shipping?: { name?: { full_name?: string }; address?: PaypalAddress };
    payments?: { captures?: PaypalCapture[] };
  }[];
  payer?: {
    email_address?: string;
    name?: { given_name?: string; surname?: string };
    phone?: { phone_number?: { national_number?: string } };
    address?: { country_code?: string };
  };
  links?: { href: string; rel: string }[];
}

export function createOrder(creds: Creds, body: unknown, requestId: string): Promise<PaypalOrder> {
  return api<PaypalOrder>(creds, "POST", "/v2/checkout/orders", body, { "PayPal-Request-Id": requestId });
}

export function getOrder(creds: Creds, orderId: string): Promise<PaypalOrder> {
  return api<PaypalOrder>(creds, "GET", `/v2/checkout/orders/${encodeURIComponent(orderId)}`);
}

export function captureOrder(creds: Creds, orderId: string): Promise<PaypalOrder> {
  return api<PaypalOrder>(creds, "POST", `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, {
    "PayPal-Request-Id": `capture-${orderId}`,
    Prefer: "return=representation",
  });
}

export function refundCapture(
  creds: Creds,
  captureId: string,
  amount: PaypalMoney,
  requestId: string,
  note: string | null,
): Promise<{ id: string; status: string; amount?: PaypalMoney }> {
  return api(creds, "POST", `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
    amount,
    ...(note ? { note_to_payer: note.slice(0, 255) } : {}),
  }, { "PayPal-Request-Id": requestId, Prefer: "return=representation" });
}

export async function createWebhook(creds: Creds, url: string, events: readonly string[]): Promise<string> {
  const res = await api<{ id: string }>(creds, "POST", "/v1/notifications/webhooks", {
    url,
    event_types: events.map((name) => ({ name })),
  });
  return res.id;
}

/** Removes webhooks pointing at this URL (or with this id), so a reconnect doesn't leave a stale one. */
export async function deleteWebhooksFor(creds: Creds, url: string, id: string | null): Promise<void> {
  const list = await api<{ webhooks?: { id: string; url: string }[] }>(creds, "GET", "/v1/notifications/webhooks");
  for (const w of list.webhooks ?? []) {
    if (w.url === url || w.id === id) await api(creds, "DELETE", `/v1/notifications/webhooks/${encodeURIComponent(w.id)}`);
  }
}

/**
 * PayPal checks the signature and certificate chain for us. The event goes back byte for byte (not
 * re-serialised), since the signature covers the exact body PayPal sent.
 */
export async function verifyWebhookSignature(creds: Creds, webhookId: string, headers: Headers, rawBody: string): Promise<boolean> {
  const h = (name: string) => headers.get(name) ?? "";
  const fields = JSON.stringify({
    auth_algo: h("paypal-auth-algo"),
    cert_url: h("paypal-cert-url"),
    transmission_id: h("paypal-transmission-id"),
    transmission_sig: h("paypal-transmission-sig"),
    transmission_time: h("paypal-transmission-time"),
    webhook_id: webhookId,
  });
  try {
    const res = await api<{ verification_status?: string }>(
      creds,
      "POST",
      "/v1/notifications/verify-webhook-signature",
      undefined,
      {},
      `${fields.slice(0, -1)},"webhook_event":${rawBody}}`,
    );
    return res.verification_status === "SUCCESS";
  } catch (err) {
    console.error("[paypal] webhook verification failed", err);
    return false;
  }
}

export function firstCapture(order: PaypalOrder): PaypalCapture | null {
  return order.purchase_units?.[0]?.payments?.captures?.[0] ?? null;
}
