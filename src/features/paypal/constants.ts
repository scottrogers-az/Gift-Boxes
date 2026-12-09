import type { IsoDateTime } from "@/features/shared/types";

export const PAYPAL_WEBHOOK_PATH = "/api/webhooks/paypal";

export const PAYPAL_WEBHOOK_EVENTS = [
  "CHECKOUT.ORDER.APPROVED",
  "PAYMENT.CAPTURE.COMPLETED",
  "PAYMENT.CAPTURE.DENIED",
  "PAYMENT.CAPTURE.REFUNDED",
  "CUSTOMER.DISPUTE.CREATED",
] as const;

// Currencies PayPal accepts for payments. HUF and TWD are left out: PayPal takes them only as whole units.
export const PAYPAL_CURRENCIES = new Set([
  "AUD", "BRL", "CAD", "CNY", "CZK", "DKK", "EUR", "HKD", "ILS", "JPY", "MYR", "MXN",
  "NZD", "NOK", "PHP", "PLN", "GBP", "SGD", "SEK", "CHF", "THB", "USD",
]);

export type PaypalEnv = "live" | "sandbox";

/** Display half of the connection; the client secret lives in `private/paypalConnection`. */
export interface PaypalSettings {
  connected: boolean;
  enabled: boolean;
  env: PaypalEnv;
  clientIdLast4: string | null;
  webhookId: string | null;
  connectedAt: IsoDateTime | null;
}

export const PAYPAL_DEFAULTS: PaypalSettings = {
  connected: false,
  enabled: false,
  env: "live",
  clientIdLast4: null,
  webhookId: null,
  connectedAt: null,
};
