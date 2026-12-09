import "server-only";

import Stripe from "stripe";
import { headers } from "next/headers";
import { readStripeConnectionSecret } from "@/features/payments/server/connection";
import { STRIPE_WEBHOOK_PATH } from "@/features/payments/constants";

export type StripeKeySource = "connection" | "env" | null;

/**
 * The one place a Stripe client for the store's own account is built: the restricted key
 * connected in Settings → Payments, or `STRIPE_SECRET_KEY` when nothing is connected, so
 * existing env-based setups keep working.
 */
export async function getStoreStripe(): Promise<Stripe | null> {
  const conn = await readStripeConnectionSecret();
  const key = conn?.restrictedKey || process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key) : null;
}

/** Signing secret for the store's webhook endpoint, falling back to `STRIPE_WEBHOOK_SECRET`. */
export async function getStoreWebhookSecret(): Promise<string | null> {
  const conn = await readStripeConnectionSecret();
  if (conn) return conn.webhookSecret || null;
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

export async function getStripeKeySource(): Promise<StripeKeySource> {
  if (await readStripeConnectionSecret()) return "connection";
  return process.env.STRIPE_SECRET_KEY ? "env" : null;
}

export async function isStoreStripeReady(): Promise<boolean> {
  return Boolean((await getStoreStripe()) && (await getStoreWebhookSecret()));
}

export function isLiveKey(key: string): boolean {
  return key.startsWith("rk_live_");
}

export interface ProbeResult {
  accountId: string | null;
  accountName: string | null;
}

/** Proves a pasted key works. Missing Account read only loses the display name. */
export async function probeRestrictedKey(key: string): Promise<ProbeResult> {
  const stripe = new Stripe(key);
  try {
    const account = await stripe.accounts.retrieve();
    return {
      accountId: account.id,
      accountName:
        account.settings?.dashboard?.display_name ?? account.business_profile?.name ?? null,
    };
  } catch (err) {
    if (err instanceof Stripe.errors.StripePermissionError) {
      // A permission error still proves the key authenticates.
      return { accountId: null, accountName: null };
    }
    throw err;
  }
}

/** The app URL from configuration only (never a request's host header), for links sent by email. */
export function getConfiguredAppUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercelHost ? `https://${vercelHost}` : null;
}

export async function getAppUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelHost) return `https://${vercelHost}`;
  // The webhook endpoint is registered at this URL, so only a plain host[:port] is accepted.
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return "http://localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

export async function getStripeWebhookUrl(): Promise<string> {
  return `${await getAppUrl()}${STRIPE_WEBHOOK_PATH}`;
}
