import "server-only";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_SLACK_EVENTS,
  isIntegrationEvent,
  type DeliveryStatus,
  type IntegrationEventType,
  type IntegrationSettings,
  type WebhookEndpoint,
} from "../types";

// Admin SDK only (`private` is closed to clients): it holds the Slack URL and signing secrets.
// Endpoints are a map keyed by id so a delivery can stamp `webhooks.{id}.lastDelivery` alone.
export function integrationsRef() {
  return getAdminDb().collection("private").doc("integrations");
}

function events(value: unknown, fallback: IntegrationEventType[] = []): IntegrationEventType[] {
  return Array.isArray(value) ? [...new Set(value.filter(isIntegrationEvent))] : fallback;
}

function delivery(value: unknown): DeliveryStatus | null {
  const d = value as Partial<DeliveryStatus> | null | undefined;
  if (!d || typeof d.at !== "string") return null;
  return {
    at: d.at,
    ok: d.ok === true,
    status: typeof d.status === "number" ? d.status : null,
    error: typeof d.error === "string" ? d.error : null,
  };
}

function endpoint(id: string, value: unknown): WebhookEndpoint | null {
  const d = value as Partial<WebhookEndpoint> | undefined;
  if (!d || typeof d.url !== "string" || typeof d.secret !== "string") return null;
  return {
    id,
    url: d.url,
    secret: d.secret,
    events: events(d.events),
    enabled: d.enabled !== false,
    createdAt: typeof d.createdAt === "string" ? d.createdAt : "",
    lastDelivery: delivery(d.lastDelivery),
    ...(d.kind === "leadstack" ? { kind: "leadstack" as const } : {}),
  };
}

export function normalizeIntegrations(data: Record<string, unknown> | undefined): IntegrationSettings {
  const slack = (data?.slack ?? {}) as Record<string, unknown>;
  const hooks = (data?.webhooks ?? {}) as Record<string, unknown>;
  const threshold = Number(data?.lowStockThreshold);
  return {
    slack: {
      url: typeof slack.url === "string" ? slack.url : "",
      events: events(slack.events, DEFAULT_SLACK_EVENTS),
      lastDelivery: delivery(slack.lastDelivery),
    },
    webhooks: Object.entries(hooks)
      .map(([id, v]) => endpoint(id, v))
      .filter((e): e is WebhookEndpoint => e !== null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    lowStockThreshold:
      Number.isInteger(threshold) && threshold >= 0 && threshold <= 10_000 ? threshold : DEFAULT_LOW_STOCK_THRESHOLD,
  };
}

export async function getIntegrationSettings(): Promise<IntegrationSettings> {
  if (!isAdminConfigured()) return normalizeIntegrations(undefined);
  return normalizeIntegrations((await integrationsRef().get()).data());
}
