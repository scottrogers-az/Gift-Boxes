import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export type LinkPurpose = "unsubscribe" | "confirm" | "recover" | "review";

function sign(purpose: LinkPurpose, email: string, key: string): string {
  return createHmac("sha256", key).update(`${purpose}:${email.trim().toLowerCase()}`).digest("hex");
}

/** HMAC for an email link; null when no cookie secret is configured. */
export function signEmailLink(purpose: LinkPurpose, email: string): string | null {
  const key = process.env.COOKIE_SECRET_CURRENT;
  return key ? sign(purpose, email, key) : null;
}

// Links signed before a cookie-secret rotation keep working.
export function verifyEmailLink(purpose: LinkPurpose, email: string, signature: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false;
  const given = Buffer.from(signature, "hex");
  return [process.env.COOKIE_SECRET_CURRENT, process.env.COOKIE_SECRET_PREVIOUS]
    .filter((k): k is string => Boolean(k))
    .some((key) => timingSafeEqual(Buffer.from(sign(purpose, email, key), "hex"), given));
}

export function emailLinkUrl(appUrl: string, path: string, purpose: LinkPurpose, email: string): string | null {
  const s = signEmailLink(purpose, email);
  if (!s) return null;
  return `${appUrl}${path}?e=${encodeURIComponent(email.trim().toLowerCase())}&s=${s}`;
}
