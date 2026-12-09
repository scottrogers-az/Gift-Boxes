import type { ConsentSource, Customer, MarketingConsentState } from "@/features/customers/types";

export const CONSENT_LABELS: Record<MarketingConsentState, string> = {
  subscribed: "Subscribed",
  pending: "Pending",
  not_subscribed: "Not subscribed",
  unsubscribed: "Unsubscribed",
};

export const CONSENT_SOURCE_LABELS: Record<ConsentSource, string> = {
  checkout: "at checkout",
  form: "sign-up form",
  account: "customer account",
  import: "CSV import",
  staff: "changed by staff",
  unsubscribe: "unsubscribe link",
  bounce: "email bounced",
  complaint: "marked as spam",
};

export function customerDisplayName(c: Pick<Customer, "firstName" | "lastName" | "email">): string {
  return [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email;
}

export function defaultAddress(c: Pick<Customer, "addresses" | "defaultAddressId">) {
  return c.addresses.find((a) => a.id === c.defaultAddressId) ?? c.addresses[0] ?? null;
}

export function customerLocation(c: Pick<Customer, "addresses" | "defaultAddressId">): string {
  const a = defaultAddress(c);
  return a ? [a.city, a.provinceCode ?? a.province, a.country].filter(Boolean).join(", ") : "";
}
