"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storeHomeHref } from "@/lib/storefront/home-href";
import {
  STOREFRONT_ACCESS_COOKIE,
  accessCookieValue,
  getPasswordGateState,
  passwordsMatch,
  readStorefrontPassword,
} from "@/features/settings/server/storefront-password";
import { PASSWORD_PAGE_PATH } from "@/features/settings/server/password-gate";

export async function unlockStorefront(formData: FormData): Promise<void> {
  const gate = await getPasswordGateState();
  if (!gate.enabled || !gate.fingerprint) redirect(storeHomeHref());

  const given = String(formData.get("password") ?? "");
  if (!passwordsMatch(given, await readStorefrontPassword())) {
    // Slows guessing; not a full rate limit (no shared store across serverless instances).
    await new Promise((resolve) => setTimeout(resolve, 1000));
    redirect(`${PASSWORD_PAGE_PATH}?error=1`);
  }

  (await cookies()).set(STOREFRONT_ACCESS_COOKIE, accessCookieValue(gate.fingerprint), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(storeHomeHref());
}
