import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isSellerDeployment } from "@/config/landing";
import { getSellerSettings } from "@/features/seller/settings";
import { enforceStorefrontPassword } from "@/features/settings/server/password-gate";

/**
 * Gate for every storefront page. With LANDING_VARIANT "main", store pages redirect to
 * "/" while the storefront preview is off. Everywhere, visitors are sent to /password while
 * password protection is on (pass `passwordGate: false` for pages that must stay open,
 * like /account and /password itself). Store pages render per request so a settings
 * change shows immediately; the settings reads behind this are cached.
 */
export async function requireStorefrontPreview({
  passwordGate = true,
}: { passwordGate?: boolean } = {}): Promise<void> {
  await connection();
  if (isSellerDeployment()) {
    const { storefrontPreview } = await getSellerSettings();
    if (!storefrontPreview) redirect("/");
  }
  if (passwordGate) await enforceStorefrontPassword();
}
