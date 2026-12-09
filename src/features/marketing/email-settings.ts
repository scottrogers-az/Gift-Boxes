import { asRecord, bool, str } from "@/features/settings/normalize";
import type { IsoDateTime } from "@/features/shared/types";

/** `settings/marketingEmail`. Sender name and reply-to come from Settings → Notifications. */
export interface MarketingEmailSettings {
  /** New subscribers confirm by email before they count as subscribed. */
  doubleOptIn: boolean;
  /** Postal address shown in every marketing email footer; blank = the store address. */
  footerAddress: string;
  /** Monthly cap on Higgsfield image generation spend (USD), so a busy month can't run up a bill. */
  aiMonthlyBudgetUsd: number;
  updatedAt: IsoDateTime | null;
}

export const MARKETING_EMAIL_DEFAULTS: MarketingEmailSettings = {
  doubleOptIn: false,
  footerAddress: "",
  aiMonthlyBudgetUsd: 20,
  updatedAt: null,
};

export function normalizeMarketingEmailSettings(raw: unknown): MarketingEmailSettings {
  const r = asRecord(raw);
  return {
    doubleOptIn: bool(r.doubleOptIn, MARKETING_EMAIL_DEFAULTS.doubleOptIn),
    footerAddress: str(r.footerAddress, "", 300),
    aiMonthlyBudgetUsd: Math.max(0, Math.min(10_000, Number.isFinite(Number(r.aiMonthlyBudgetUsd)) ? Number(r.aiMonthlyBudgetUsd) : MARKETING_EMAIL_DEFAULTS.aiMonthlyBudgetUsd)),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : null,
  };
}
