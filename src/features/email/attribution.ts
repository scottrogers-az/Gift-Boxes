export const MARKETING_CLICK_COOKIE = "mc";
export const MARKETING_CLICK_TTL_S = 7 * 24 * 60 * 60;

export interface MarketingAttribution {
  campaignId: string;
  clickedAt: string;
}

/** The click cookie's value (`{id}.{epoch ms}`), if it's well formed and inside the 7-day window. */
export function parseMarketingClick(value: string | undefined, now = Date.now()): MarketingAttribution | null {
  const match = /^([A-Za-z0-9]{1,64})\.(\d{13})$/.exec(value ?? "");
  if (!match) return null;
  const at = Number(match[2]);
  if (at > now + 60_000 || now - at > MARKETING_CLICK_TTL_S * 1000) return null;
  return { campaignId: match[1], clickedAt: new Date(at).toISOString() };
}
