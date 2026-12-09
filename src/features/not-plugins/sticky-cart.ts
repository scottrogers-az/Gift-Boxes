export type StickyCartDevices = "all" | "mobile" | "desktop";

export interface StickyCartSettings {
  enabled: boolean;
  devices: StickyCartDevices;
  /** Shows the variant picker's current choice ("Sage / 1L") next to the title. */
  showVariant: boolean;
}

export const STICKY_CART_DEFAULTS: StickyCartSettings = {
  enabled: false,
  devices: "all",
  showVariant: true,
};

export function normalizeStickyCartSettings(raw: unknown): StickyCartSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const devices =
    r.devices === "mobile" || r.devices === "desktop" ? r.devices : "all";
  return {
    enabled: r.enabled === true,
    devices,
    showVariant: r.showVariant !== false,
  };
}
