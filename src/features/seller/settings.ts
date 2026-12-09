import "server-only";

export interface SellerSettings {
  storefrontPreview: boolean;
  launchPricing: boolean;
}

// The storefront is always public here; only read when LANDING_VARIANT is "main".
export async function getSellerSettings(): Promise<SellerSettings> {
  return { storefrontPreview: true, launchPricing: false };
}
