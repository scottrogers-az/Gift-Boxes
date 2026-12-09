import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import { getTwilio, getTwilioFrom, isTwilioConfigured } from "./client";

export interface SendPromoResult {
  sent: number;
  failed: number;
  skipped: number;
  errors: Array<{ phone: string; reason: string }>;
}

export async function getOptedInPhones(): Promise<string[]> {
  const snap = await getAdminDb()
    .collection("users")
    .where("smsOptIn", "==", true)
    .get();

  const set = new Set<string>();
  for (const doc of snap.docs) {
    const phone = doc.data().phone;
    if (typeof phone === "string" && phone.trim()) {
      set.add(phone.trim());
    }
  }
  return Array.from(set);
}

/** Callers must be staff-gated. */
export async function sendPromoToOptedIn(
  message: string,
): Promise<
  | { configured: false; reason: string }
  | ({ configured: true } & SendPromoResult)
> {
  if (!isTwilioConfigured()) {
    return { configured: false, reason: "Twilio is not configured" };
  }

  const client = getTwilio();
  const from = getTwilioFrom();
  if (!client || !from) {
    return { configured: false, reason: "Twilio client could not initialize" };
  }

  const phones = await getOptedInPhones();
  const result: SendPromoResult = {
    sent: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  for (const phone of phones) {
    if (!/^\+?[1-9]\d{6,14}$/.test(phone.replace(/[\s()-]/g, ""))) {
      result.skipped += 1;
      result.errors.push({ phone, reason: "Invalid phone format" });
      continue;
    }
    try {
      await client.messages.create({ body: message, from, to: phone });
      result.sent += 1;
    } catch (err) {
      result.failed += 1;
      result.errors.push({
        phone,
        reason: err instanceof Error ? err.message : "Unknown Twilio error",
      });
    }
  }

  return { configured: true, ...result };
}
