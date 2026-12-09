import "server-only";

import { cache } from "react";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import { asRecord, bool, iso, nullableStr } from "@/features/settings/normalize";
import { PAYPAL_DEFAULTS, type PaypalEnv, type PaypalSettings } from "@/features/paypal/constants";

export interface PaypalCredentials {
  clientId: string;
  clientSecret: string;
  env: PaypalEnv;
  webhookId: string | null;
}

function normalize(value: unknown): PaypalSettings {
  const raw = asRecord(value);
  return {
    connected: bool(raw.connected, false),
    enabled: bool(raw.enabled, false),
    env: raw.env === "sandbox" ? "sandbox" : "live",
    clientIdLast4: nullableStr(raw.clientIdLast4, 4),
    webhookId: nullableStr(raw.webhookId, 100),
    connectedAt: iso(raw.connectedAt),
  };
}

export const paypalSettingsDoc = defineSettingsDoc("paypal", PAYPAL_DEFAULTS, normalize);
export const getPaypalSettings = paypalSettingsDoc.load;

function secretRef() {
  return getAdminDb().collection("private").doc("paypalConnection");
}

export const readPaypalCredentials = cache(async (): Promise<PaypalCredentials | null> => {
  if (!isAdminConfigured()) return null;
  try {
    const d = (await secretRef().get()).data();
    if (typeof d?.clientId !== "string" || typeof d.clientSecret !== "string" || !d.clientId || !d.clientSecret) return null;
    return {
      clientId: d.clientId,
      clientSecret: d.clientSecret,
      env: d.env === "sandbox" ? "sandbox" : "live",
      webhookId: typeof d.webhookId === "string" && d.webhookId ? d.webhookId : null,
    };
  } catch (err) {
    console.error("Failed to read the PayPal connection", err);
    return null;
  }
});

/** Credentials for checkout: only when PayPal is connected and switched on. */
export async function activePaypalCredentials(): Promise<PaypalCredentials | null> {
  const settings = await getPaypalSettings();
  return settings.connected && settings.enabled ? readPaypalCredentials() : null;
}

export async function writePaypalConnection(creds: PaypalCredentials, enabled: boolean): Promise<void> {
  await secretRef().set(creds);
  await paypalSettingsDoc.save({
    connected: true,
    enabled,
    env: creds.env,
    clientIdLast4: creds.clientId.slice(-4),
    webhookId: creds.webhookId,
    connectedAt: new Date().toISOString(),
  });
}

export async function setPaypalEnabled(enabled: boolean): Promise<void> {
  const current = await paypalSettingsDoc.load();
  await paypalSettingsDoc.save({ ...current, enabled });
}

export async function deletePaypalConnection(): Promise<void> {
  await secretRef().delete();
  await paypalSettingsDoc.save(PAYPAL_DEFAULTS);
}
