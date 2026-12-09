"use server";

import { randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import {
  ALL_EVENTS,
  LEADSTACK_EVENTS,
  MAX_WEBHOOKS,
  SLACK_EVENTS,
  isIntegrationEvent,
  isSlackWebhookUrl,
  parseLeadStackCode,
  webhookUrlError,
  type DeliveryStatus,
  type IntegrationEventType,
  type IntegrationSettings,
} from "../types";
import { getIntegrationSettings, integrationsRef } from "./settings";
import { recordDelivery, sendSlack, sendWebhook } from "./deliver";
import { sampleOrderData } from "./payloads";
import { slackText } from "./slack";

const PATH = "/admin/settings/integrations";

function pickEvents(value: unknown, allowed: readonly IntegrationEventType[]): IntegrationEventType[] {
  return Array.isArray(value) ? [...new Set(value.filter((e) => isIntegrationEvent(e) && allowed.includes(e)))] : [];
}

function newSecret(): string {
  return `whsec_${randomBytes(24).toString("base64")}`;
}

async function guard(): Promise<string | null> {
  await requirePermission("settings");
  return isAdminConfigured() ? null : "Firebase Admin isn't configured.";
}

async function fresh(): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  revalidatePath(PATH);
  return { ok: true, settings: await getIntegrationSettings() };
}

export async function saveSlackAction(input: {
  url: string;
  events: string[];
}): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const url = String(input.url ?? "").trim();
  if (url && !isSlackWebhookUrl(url)) {
    return { ok: false, error: "Paste the incoming webhook URL from Slack. It starts with https://hooks.slack.com/" };
  }
  try {
    const current = await getIntegrationSettings();
    await integrationsRef().set(
      {
        slack: {
          url,
          events: pickEvents(input.events, SLACK_EVENTS),
          lastDelivery: url === current.slack.url ? current.slack.lastDelivery : null,
        },
      },
      { merge: true },
    );
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

export async function saveLowStockThresholdAction(value: number): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 10_000) return { ok: false, error: "Enter a number from 0 to 10,000." };
  try {
    await integrationsRef().set({ lowStockThreshold: n }, { merge: true });
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

export async function sendSlackTestAction(): Promise<ActionResult<{ delivery: DeliveryStatus }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    const { slack } = await getIntegrationSettings();
    if (!slack.url) return { ok: false, error: "Save a Slack webhook URL first." };
    const delivery = await sendSlack(slack.url, slackText("order.paid", sampleOrderData()));
    await recordDelivery({ slack: slack.url }, delivery).catch(() => {});
    revalidatePath(PATH);
    return { ok: true, delivery };
  } catch (err) {
    return actionError(err, "Couldn't send the test. Try again.");
  }
}

export async function addWebhookAction(input: {
  url: string;
  events: string[];
}): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const url = String(input.url ?? "").trim();
  const urlError = webhookUrlError(url);
  if (urlError) return { ok: false, error: urlError };
  const events = pickEvents(input.events, ALL_EVENTS);
  if (events.length === 0) return { ok: false, error: "Choose at least one event." };
  try {
    const ref = integrationsRef();
    const full = await ref.firestore.runTransaction(async (tx) => {
      const existing = (await tx.get(ref)).data()?.webhooks;
      if (existing && typeof existing === "object" && Object.keys(existing).length >= MAX_WEBHOOKS) return true;
      const id = randomBytes(8).toString("hex");
      tx.set(
        ref,
        {
          webhooks: {
            [id]: { url, secret: newSecret(), events, enabled: true, createdAt: new Date().toISOString(), lastDelivery: null },
          },
        },
        { merge: true },
      );
      return false;
    });
    if (full) return { ok: false, error: `You can add up to ${MAX_WEBHOOKS} endpoints.` };
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

async function findEndpoint(id: string) {
  return /^[a-f0-9]{16}$/.test(id) ? (await getIntegrationSettings()).webhooks.find((w) => w.id === id) : undefined;
}

export async function updateWebhookAction(
  id: string,
  input: { url: string; events: string[]; enabled: boolean },
): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const url = String(input.url ?? "").trim();
  const urlError = webhookUrlError(url);
  if (urlError) return { ok: false, error: urlError };
  const events = pickEvents(input.events, ALL_EVENTS);
  if (events.length === 0) return { ok: false, error: "Choose at least one event." };
  try {
    const current = await findEndpoint(id);
    if (!current) return { ok: false, error: "That endpoint no longer exists." };
    if (current.kind === "leadstack") return { ok: false, error: "Manage LeadStack on its own card." };
    await integrationsRef().update({
      [`webhooks.${id}.url`]: url,
      [`webhooks.${id}.events`]: events,
      [`webhooks.${id}.enabled`]: input.enabled === true,
      ...(url !== current.url ? { [`webhooks.${id}.lastDelivery`]: null } : {}),
    });
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

export async function rotateWebhookSecretAction(id: string): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    const current = await findEndpoint(id);
    if (!current) return { ok: false, error: "That endpoint no longer exists." };
    // LeadStack holds the other copy of this secret; a new one here would break the connection.
    if (current.kind === "leadstack") return { ok: false, error: "Reconnect LeadStack with a new connection code instead." };
    await integrationsRef().update({ [`webhooks.${id}.secret`]: newSecret() });
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

export async function deleteWebhookAction(id: string): Promise<ActionResult<{ settings: IntegrationSettings }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    if (!(await findEndpoint(id))) return fresh();
    await integrationsRef().update({ [`webhooks.${id}`]: FieldValue.delete() });
    return fresh();
  } catch (err) {
    return actionError(err);
  }
}

/**
 * Connects a LeadStack CRM from its connection code: one webhook endpoint with LeadStack's own secret
 * and the order and customer events. The code is tested first and only saved when LeadStack accepts
 * it, so a mistyped or outdated code never replaces a connection that works.
 */
export async function connectLeadStackAction(
  code: string,
): Promise<ActionResult<{ settings: IntegrationSettings; delivery: DeliveryStatus }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const parsed = parseLeadStackCode(String(code ?? ""));
  if ("error" in parsed) return { ok: false, error: parsed.error };
  try {
    const delivery = await sendWebhook(parsed, `evt_test_${randomBytes(8).toString("hex")}`, "order.paid", sampleOrderData(), true);
    if (!delivery.ok) {
      return {
        ok: false,
        error: `LeadStack didn't accept that code (${delivery.error ?? "no answer"}). Nothing was changed. Copy the latest code from LeadStack and try again.`,
      };
    }
    const ref = integrationsRef();
    const id = randomBytes(8).toString("hex");
    const full = await ref.firestore.runTransaction(async (tx) => {
      const existing = ((await tx.get(ref)).data()?.webhooks ?? {}) as Record<string, { kind?: unknown }>;
      const old = Object.keys(existing).filter((k) => existing[k]?.kind === "leadstack");
      if (Object.keys(existing).length - old.length >= MAX_WEBHOOKS) return true;
      tx.set(
        ref,
        {
          webhooks: {
            ...Object.fromEntries(old.map((k) => [k, FieldValue.delete()])),
            [id]: {
              url: parsed.url,
              secret: parsed.secret,
              events: LEADSTACK_EVENTS,
              enabled: true,
              createdAt: new Date().toISOString(),
              lastDelivery: delivery,
              kind: "leadstack",
            },
          },
        },
        { merge: true },
      );
      return false;
    });
    if (full) return { ok: false, error: `Remove a webhook endpoint first. A store can have up to ${MAX_WEBHOOKS}.` };
    revalidatePath(PATH);
    return { ok: true, settings: await getIntegrationSettings(), delivery };
  } catch (err) {
    return actionError(err);
  }
}

export async function sendWebhookTestAction(id: string): Promise<ActionResult<{ delivery: DeliveryStatus }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    const endpoint = (await getIntegrationSettings()).webhooks.find((w) => w.id === id);
    if (!endpoint) return { ok: false, error: "That endpoint no longer exists." };
    const delivery = await sendWebhook(endpoint, `evt_test_${randomBytes(8).toString("hex")}`, "order.paid", sampleOrderData(), true);
    await recordDelivery({ webhook: id, url: endpoint.url }, delivery).catch(() => {});
    revalidatePath(PATH);
    return { ok: true, delivery };
  } catch (err) {
    return actionError(err, "Couldn't send the test. Try again.");
  }
}
