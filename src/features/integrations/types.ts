export const INTEGRATION_EVENTS = [
  { type: "order.paid", label: "New order (paid)", slack: true },
  { type: "order.fulfilled", label: "Order fulfilled", slack: true },
  { type: "order.refunded", label: "Order refunded", slack: true },
  { type: "order.cancelled", label: "Order cancelled", slack: true },
  { type: "customer.created", label: "New customer", slack: true },
  { type: "inventory.low", label: "Low stock", slack: true },
  { type: "product.updated", label: "Product created, updated or deleted", slack: false },
  { type: "inventory.changed", label: "Any stock change", slack: false },
] as const;

export type IntegrationEventType = (typeof INTEGRATION_EVENTS)[number]["type"];

export const SLACK_EVENTS = INTEGRATION_EVENTS.filter((e) => e.slack).map((e) => e.type);
export const ALL_EVENTS = INTEGRATION_EVENTS.map((e) => e.type) as IntegrationEventType[];
export const DEFAULT_SLACK_EVENTS: IntegrationEventType[] = ["order.paid", "order.refunded", "inventory.low"];

export const MAX_WEBHOOKS = 5;
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export interface DeliveryStatus {
  at: string;
  ok: boolean;
  /** HTTP status of the last attempt; null when it never got a response. */
  status: number | null;
  error: string | null;
}

export interface SlackSettings {
  /** Incoming webhook URL; empty = off. */
  url: string;
  events: IntegrationEventType[];
  lastDelivery: DeliveryStatus | null;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  /** Standard Webhooks signing secret (`whsec_…`). */
  secret: string;
  events: IntegrationEventType[];
  enabled: boolean;
  createdAt: string;
  lastDelivery: DeliveryStatus | null;
  /** Set on the endpoint made by the LeadStack card; it is managed there, not in the Webhooks list. */
  kind?: "leadstack";
}

/** What a connected LeadStack CRM is sent. */
export const LEADSTACK_EVENTS: IntegrationEventType[] = [
  "order.paid",
  "order.fulfilled",
  "order.refunded",
  "order.cancelled",
  "customer.created",
];

/**
 * A LeadStack connection code is the CRM's receiver URL with the signing secret after a #.
 * The CRM makes the secret, so there is one thing to paste and nothing to copy back.
 */
export function parseLeadStackCode(raw: string): { url: string; secret: string } | { error: string } {
  const text = raw.trim();
  const at = text.indexOf("#");
  const bad = { error: "That doesn't look like a LeadStack connection code. Copy it again from Settings → Online store in LeadStack." };
  if (at < 0) return bad;
  const url = text.slice(0, at);
  const secret = text.slice(at + 1);
  const urlError = webhookUrlError(url);
  if (urlError) return { error: urlError };
  // 32 random bytes as base64; anything much shorter is not a real signing key.
  if (!/^whsec_[A-Za-z0-9+\/]{32,128}={0,2}$/.test(secret)) return bad;
  return { url, secret };
}

export interface IntegrationSettings {
  slack: SlackSettings;
  webhooks: WebhookEndpoint[];
  lowStockThreshold: number;
}

export function isIntegrationEvent(value: unknown): value is IntegrationEventType {
  return typeof value === "string" && (ALL_EVENTS as string[]).includes(value);
}

export function isSlackWebhookUrl(url: string): boolean {
  return /^https:\/\/hooks\.slack\.com\/[\w/-]+$/.test(url);
}

/** https only, and no local, private-network or bare-IP hosts. */
export function webhookUrlError(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "Enter a full URL starting with https://";
  }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== "https:") return "The URL must start with https://";
  if (u.username || u.password) return "Leave the username and password out of the URL.";
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":") ||
    !host.includes(".")
  ) {
    return "Use a public web address, not a local or IP address.";
  }
  if (raw.length > 2000) return "That URL is too long.";
  return null;
}
