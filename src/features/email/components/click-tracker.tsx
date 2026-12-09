"use client";

import { useEffect } from "react";
import { MARKETING_CLICK_COOKIE, MARKETING_CLICK_TTL_S } from "@/features/email/attribution";

/**
 * Remembers the last marketing email a visitor arrived from (the `mc` param on email links), in a
 * first-party cookie, so an order placed within 7 days is credited to it. Only for visitors who
 * accepted cookies in the consent banner: attribution isn't strictly necessary.
 */
export function CampaignClickTracker() {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("mc");
    if (!id || !/^[A-Za-z0-9]{1,64}$/.test(id)) return;
    try {
      if (window.localStorage.getItem("cookie_consent") !== "accepted") return;
    } catch {
      return;
    }
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${MARKETING_CLICK_COOKIE}=${id}.${Date.now()}; Max-Age=${MARKETING_CLICK_TTL_S}; Path=/; SameSite=Lax${secure}`;
  }, []);
  return null;
}
