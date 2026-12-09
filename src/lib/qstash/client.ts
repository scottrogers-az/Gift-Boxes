import "server-only";

import { Client, Receiver } from "@upstash/qstash";
import { getAppUrl } from "@/features/payments/server/stripe-client";

export function isQStashConfigured(): boolean {
  return Boolean(
    process.env.QSTASH_TOKEN && process.env.QSTASH_CURRENT_SIGNING_KEY && process.env.QSTASH_NEXT_SIGNING_KEY,
  );
}

let _client: Client | null = null;

export function getQStash(): Client | null {
  const token = process.env.QSTASH_TOKEN;
  if (!token) return null;
  if (!_client) _client = new Client({ token, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
  return _client;
}

/** The app URL when QStash can reach it (https, not localhost); null otherwise. */
export async function publicAppUrl(): Promise<string | null> {
  const url = await getAppUrl();
  if (!url.startsWith("https://") || /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url)) return null;
  return url;
}

/**
 * True when the request carries a valid QStash signature for this body and path. Pass the raw
 * body text, read before any JSON parsing.
 */
export async function verifyQStashRequest(request: Request, rawBody: string, path: string): Promise<boolean> {
  const signature = request.headers.get("upstash-signature");
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!signature || !currentSigningKey || !nextSigningKey) return false;
  try {
    return await new Receiver({ currentSigningKey, nextSigningKey }).verify({
      signature,
      body: rawBody,
      url: `${await getAppUrl()}${path}`,
    });
  } catch {
    return false;
  }
}
