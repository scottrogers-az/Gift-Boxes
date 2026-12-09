import "server-only";

import {
  CHECKOUT_DEFAULTS,
  NOTIFICATION_DEFAULTS,
  POLICY_DEFAULTS,
  PREFERENCES_DEFAULTS,
  SHIPPING_DEFAULTS,
  STORE_DEFAULTS,
  TAX_DEFAULTS,
} from "@/config/store-defaults";
import {
  asRecord,
  iso,
  normalizeCheckoutSettings,
  normalizeNotificationSettings,
  normalizePolicySettings,
  normalizePreferences,
  normalizeShippingSettings,
  normalizeStoreSettings,
  normalizeTaxSettings,
} from "@/features/settings/normalize";
import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import type { PolicyHandle, PolicySettings } from "@/features/content/types";

export const storeSettingsDoc = defineSettingsDoc("store", STORE_DEFAULTS, normalizeStoreSettings);
export const checkoutSettingsDoc = defineSettingsDoc("checkout", CHECKOUT_DEFAULTS, normalizeCheckoutSettings);
export const shippingSettingsDoc = defineSettingsDoc("shipping", SHIPPING_DEFAULTS, normalizeShippingSettings);
export const taxSettingsDoc = defineSettingsDoc("taxes", TAX_DEFAULTS, normalizeTaxSettings);
export const notificationSettingsDoc = defineSettingsDoc(
  "notifications",
  NOTIFICATION_DEFAULTS,
  normalizeNotificationSettings,
);
export const preferencesDoc = defineSettingsDoc("preferences", PREFERENCES_DEFAULTS, normalizePreferences);
export const policySettingsDoc = defineSettingsDoc(
  "policies",
  { policies: POLICY_DEFAULTS, updatedAt: null as string | null },
  (raw) => ({
    policies: normalizePolicySettings(asRecord(raw).policies),
    updatedAt: iso(asRecord(raw).updatedAt),
  }),
);

export const getStoreSettings = storeSettingsDoc.load;
export const getCheckoutSettings = checkoutSettingsDoc.load;
export const getShippingSettings = shippingSettingsDoc.load;
export const getTaxSettings = taxSettingsDoc.load;
export const getNotificationSettings = notificationSettingsDoc.load;
export const getOnlineStorePreferences = preferencesDoc.load;

export async function getPolicies(): Promise<PolicySettings> {
  return (await policySettingsDoc.load()).policies;
}

export async function getPolicy(handle: PolicyHandle) {
  return (await getPolicies())[handle];
}

export async function getStoreName(): Promise<string> {
  return (await getStoreSettings()).name;
}
