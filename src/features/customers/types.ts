import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime, MailingAddress } from "@/features/shared/types";

export type CustomerAccountState = "enabled" | "disabled" | "invited" | "guest";
export type MarketingConsentState = "subscribed" | "not_subscribed" | "unsubscribed" | "pending";

/** Where the latest consent change came from (Shopify records this as the opt-in source). */
export type ConsentSource = "checkout" | "form" | "account" | "import" | "staff" | "unsubscribe" | "bounce" | "complaint";

export interface MarketingConsent {
  state: MarketingConsentState;
  updatedAt: IsoDateTime | null;
  source?: ConsentSource | null;
}

export interface CustomerAddress extends MailingAddress {
  id: string;
}

export interface Customer {
  id: string;
  /** Firebase Auth uid when the customer has an account; null for guests. */
  uid: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  state: CustomerAccountState;
  addresses: CustomerAddress[];
  defaultAddressId: string | null;
  emailMarketingConsent: MarketingConsent;
  smsMarketingConsent: MarketingConsent;
  tags: string[];
  note: string | null;
  ordersCount: number;
  amountSpent: MinorUnits;
  lastOrderId: string | null;
  /** Set from the order upsert (customers created before this field existed have none). */
  lastOrderAt?: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
