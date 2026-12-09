import "server-only";

import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import {
  MARKETING_EMAIL_DEFAULTS,
  normalizeMarketingEmailSettings,
} from "@/features/marketing/email-settings";

export const marketingEmailSettingsDoc = defineSettingsDoc(
  "marketingEmail",
  MARKETING_EMAIL_DEFAULTS,
  normalizeMarketingEmailSettings,
);
export const getMarketingEmailSettings = marketingEmailSettingsDoc.load;
