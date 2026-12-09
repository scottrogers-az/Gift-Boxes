export interface BackInStockSettings {
  enabled: boolean;
  buttonLabel: string;
  /** Adds "Also email me news and offers" to the form (a normal sign-up, so double opt-in applies). */
  offerMarketing: boolean;
}

export const BACK_IN_STOCK_DEFAULTS: BackInStockSettings = {
  enabled: false,
  buttonLabel: "Notify me when it's back",
  offerMarketing: true,
};

export function normalizeBackInStockSettings(
  raw: unknown
): BackInStockSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const label =
    typeof r.buttonLabel === "string" ? r.buttonLabel.trim().slice(0, 40) : "";
  return {
    enabled: r.enabled === true,
    buttonLabel: label || BACK_IN_STOCK_DEFAULTS.buttonLabel,
    offerMarketing: r.offerMarketing !== false,
  };
}
