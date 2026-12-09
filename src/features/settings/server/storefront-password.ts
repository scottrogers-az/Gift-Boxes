import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getOnlineStorePreferences, preferencesDoc } from "@/features/settings/server/loaders";

export const STOREFRONT_ACCESS_COOKIE = "storefront_access";

function passwordRef() {
  return getAdminDb().collection("private").doc("storefrontPassword");
}

/** Admin only: the plain password, shown on the Preferences page like Shopify does. */
export async function readStorefrontPassword(): Promise<string> {
  if (!isAdminConfigured()) return "";
  try {
    const value = (await passwordRef().get()).data()?.password;
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

export async function writeStorefrontPassword(password: string): Promise<void> {
  await passwordRef().set({ password, updatedAt: new Date().toISOString() });
}

function fingerprint(password: string): string {
  return createHash("sha256").update(`storefront:${password}`).digest("hex");
}

// Cached under the preferences tag so the gate costs no Firestore read per request;
// only a fingerprint is cached, never the password.
const readGateCached = unstable_cache(
  async (): Promise<string | null> => {
    const value = (await passwordRef().get()).data()?.password;
    return typeof value === "string" && value ? fingerprint(value) : null;
  },
  ["storefront-password-gate"],
  { tags: [preferencesDoc.tag] },
);

export interface PasswordGateState {
  enabled: boolean;
  fingerprint: string | null;
}

export const getPasswordGateState = cache(async (): Promise<PasswordGateState> => {
  const prefs = await getOnlineStorePreferences();
  if (!prefs.passwordEnabled || !isAdminConfigured()) return { enabled: false, fingerprint: null };
  try {
    const fp = await readGateCached();
    return { enabled: Boolean(fp), fingerprint: fp };
  } catch (err) {
    console.warn("Failed to read storefront password state", err);
    return { enabled: false, fingerprint: null };
  }
});

function signingKeys(): string[] {
  const keys = [process.env.COOKIE_SECRET_CURRENT, process.env.COOKIE_SECRET_PREVIOUS].filter(
    (k): k is string => Boolean(k),
  );
  // Without cookie secrets the fingerprint alone still requires knowing the password.
  return keys.length ? keys : [""];
}

function sign(fp: string, key: string): string {
  return createHmac("sha256", `${key}:${fp}`).update("storefront-access").digest("base64url");
}

/** Cookie value for a visitor who entered the password; changes when the password does. */
export function accessCookieValue(fp: string): string {
  return sign(fp, signingKeys()[0]);
}

export function isAccessCookieValid(value: string | undefined, fp: string): boolean {
  if (!value) return false;
  const given = Buffer.from(value);
  return signingKeys().some((key) => {
    const expected = Buffer.from(sign(fp, key));
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}

export function passwordsMatch(given: string, stored: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(stored).digest();
  return stored.length > 0 && timingSafeEqual(a, b);
}
