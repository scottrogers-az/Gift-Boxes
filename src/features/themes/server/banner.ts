import "server-only";

import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import { asRecord, bool, str } from "@/features/settings/normalize";
import type { BannerSettings } from "@/lib/firestore/settings";

const BANNER_DEFAULTS: BannerSettings = {
  enabled: true,
  message: "Free shipping on orders over $50",
  linkUrl: "/collections/all",
  linkLabel: "Shop now",
  countdownEnabled: false,
  countdownEndsAt: "",
};

/**
 * Marketing → Announcement banner (`settings/banner`, written from the client by the
 * marketing widget). The announcement bar section shows it when its source is "marketing".
 */
export const bannerSettingsDoc = defineSettingsDoc<BannerSettings>("banner", BANNER_DEFAULTS, (raw) => {
  const r = asRecord(raw);
  return {
    enabled: bool(r.enabled, BANNER_DEFAULTS.enabled),
    message: str(r.message, BANNER_DEFAULTS.message, 300),
    linkUrl: str(r.linkUrl, "", 500),
    linkLabel: str(r.linkLabel, "", 60),
    countdownEnabled: bool(r.countdownEnabled, false),
    countdownEndsAt: str(r.countdownEndsAt, "", 40),
  };
});
