import type { Image, IsoDateTime, MailingAddress } from "@/features/shared/types";
import type { WeightUnit } from "@/features/products/types";

export type UnitSystem = "metric" | "imperial";

export interface StoreSettings {
  name: string;
  contactEmail: string;
  phone: string;
  address: MailingAddress;
  currencyCode: string;
  timezone: string;
  unitSystem: UnitSystem;
  weightUnit: WeightUnit;
  orderIdPrefix: string;
  orderIdSuffix: string;
  updatedAt: IsoDateTime | null;
}

export type FieldRequirement = "hidden" | "optional" | "required";

export interface CheckoutSettings {
  contactMethod: "email" | "email_or_phone";
  customerAccounts: "disabled" | "optional" | "required";
  companyField: FieldRequirement;
  addressLine2Field: FieldRequirement;
  phoneField: FieldRequirement;
  marketingConsentDefault: boolean;
  updatedAt: IsoDateTime | null;
}

/** Display half of the Stripe connection. The key itself lives in `private/stripeConnection`. */
export interface PaymentSettings {
  connected: boolean;
  ready: boolean;
  accountId: string | null;
  accountName: string | null;
  livemode: boolean;
  keyLast4: string | null;
  webhookEndpointId: string | null;
  connectedAt: IsoDateTime | null;
}

/** The storefront password itself lives in `private/storefrontPassword`. */
export interface OnlineStorePreferences {
  title: string;
  metaDescription: string;
  socialImage: Image | null;
  passwordEnabled: boolean;
  passwordMessage: string;
  updatedAt: IsoDateTime | null;
}
