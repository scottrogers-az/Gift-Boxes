import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";
import {
  STOREFRONT_ACCESS_COOKIE,
  getPasswordGateState,
  isAccessCookieValid,
} from "@/features/settings/server/storefront-password";

export const metadata: Metadata = {
  title: "Opening soon",
  robots: { index: false, follow: false },
};

export default async function PasswordPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview({ passwordGate: false });
  const params = await searchParams;
  const previewing = params.themePreview === "draft";
  const gate = await getPasswordGateState();
  // The theme editor previews this template even while the password is off.
  if (!previewing) {
    if (!gate.enabled || !gate.fingerprint) redirect(storeHomeHref());
    const jar = await cookies();
    if (isAccessCookieValid(jar.get(STOREFRONT_ACCESS_COOKIE)?.value, gate.fingerprint)) redirect(storeHomeHref());
  }
  return <TemplatePage context={await storefrontContext("password", params)} chrome={false} />;
}
