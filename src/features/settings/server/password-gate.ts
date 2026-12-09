import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaffAccess } from "@/features/staff/server/access";
import {
  STOREFRONT_ACCESS_COOKIE,
  getPasswordGateState,
  isAccessCookieValid,
} from "@/features/settings/server/storefront-password";

export const PASSWORD_PAGE_PATH = "/password";

/** Redirects visitors to /password while the store is password protected. Staff pass through. */
export async function enforceStorefrontPassword(): Promise<void> {
  const gate = await getPasswordGateState();
  if (!gate.enabled || !gate.fingerprint) return;
  const jar = await cookies();
  if (isAccessCookieValid(jar.get(STOREFRONT_ACCESS_COOKIE)?.value, gate.fingerprint)) return;
  if (await getStaffAccess()) return;
  redirect(PASSWORD_PAGE_PATH);
}
