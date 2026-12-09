// Keep "store"; other values are not supported in this template.
export const LANDING_VARIANT: "main" | "store" = "store";

export function isSellerDeployment(): boolean {
  return LANDING_VARIANT === "main";
}
