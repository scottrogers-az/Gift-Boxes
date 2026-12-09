import "server-only";

import { cache } from "react";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { PAYMENT_DEFAULTS } from "@/config/store-defaults";
import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import { asRecord, bool, iso, nullableStr } from "@/features/settings/normalize";
import type { PaymentSettings } from "@/features/settings/types";

export interface StripeConnectionSecret {
  restrictedKey: string;
  webhookSecret: string;
}

function normalizePaymentSettings(value: unknown): PaymentSettings {
  const raw = asRecord(value);
  return {
    connected: bool(raw.connected, false),
    ready: bool(raw.ready, false),
    accountId: nullableStr(raw.accountId, 100),
    accountName: nullableStr(raw.accountName, 200),
    livemode: bool(raw.livemode, false),
    keyLast4: nullableStr(raw.keyLast4, 4),
    webhookEndpointId: nullableStr(raw.webhookEndpointId, 100),
    connectedAt: iso(raw.connectedAt),
  };
}

// The display half (account name, last 4, ready) lives in settings/payments; the key and
// signing secret live in private/stripeConnection, which the rules deny to every client.
export const paymentSettingsDoc = defineSettingsDoc("payments", PAYMENT_DEFAULTS, normalizePaymentSettings);
export const getPaymentSettings = paymentSettingsDoc.load;

function secretRef() {
  return getAdminDb().collection("private").doc("stripeConnection");
}

export const readStripeConnectionSecret = cache(
  async (): Promise<StripeConnectionSecret | null> => {
    if (!isAdminConfigured()) return null;
    try {
      const data = (await secretRef().get()).data();
      if (typeof data?.restrictedKey !== "string" || !data.restrictedKey) return null;
      return {
        restrictedKey: data.restrictedKey,
        webhookSecret: typeof data.webhookSecret === "string" ? data.webhookSecret : "",
      };
    } catch (err) {
      console.error("Failed to read the Stripe connection", err);
      return null;
    }
  },
);

export async function writeStripeConnection(
  secret: StripeConnectionSecret,
  meta: Omit<PaymentSettings, "connected" | "ready" | "connectedAt">,
): Promise<void> {
  await secretRef().set(secret);
  await paymentSettingsDoc.save({
    ...meta,
    connected: true,
    ready: secret.webhookSecret.length > 0,
    connectedAt: new Date().toISOString(),
  });
}

export async function setStripeWebhookSecret(webhookSecret: string): Promise<void> {
  await secretRef().set({ webhookSecret }, { merge: true });
  const current = await paymentSettingsDoc.load();
  await paymentSettingsDoc.save({ ...current, ready: true });
}

export async function deleteStripeConnection(): Promise<void> {
  await secretRef().delete();
  await paymentSettingsDoc.save(PAYMENT_DEFAULTS);
}
