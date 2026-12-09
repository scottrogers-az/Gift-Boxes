import "server-only";

import { createHmac } from "node:crypto";
import { lookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { after } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import type { EventPayload, EventType } from "@/lib/events/types";
import {
  isIntegrationEvent,
  isSlackWebhookUrl,
  webhookUrlError,
  type DeliveryStatus,
  type IntegrationEventType,
  type WebhookEndpoint,
} from "../types";
import { buildEventData, type EventData } from "./payloads";
import { getIntegrationSettings, integrationsRef } from "./settings";
import { slackText } from "./slack";

const ATTEMPT_DELAYS_MS = [0, 1_000, 3_000];
const TIMEOUT_MS = 6_000;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

class PrivateAddressError extends Error {}

/** Resolves at connection time and refuses loopback, private, link-local and CGNAT addresses, so the checked address is the one used. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, addresses: LookupAddress[]) => {
    if (err) return callback(err, "", 4);
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
      return callback(new PrivateAddressError("private address"), "", 4);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function postOnce(url: string, body: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        headers: { ...headers, "content-length": Buffer.byteLength(body) },
        lookup: publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

const failed = (error: string, status: number | null = null): DeliveryStatus => ({
  at: new Date().toISOString(),
  ok: false,
  status,
  error,
});

/** Up to three attempts; retries network errors, timeouts, 429 and 5xx. Redirects are not followed. */
async function post(url: string, body: string, headers: Record<string, string>): Promise<DeliveryStatus> {
  if (!url.startsWith("https://")) return failed("The URL must start with https://");
  let status: number | null = null;
  let error: string | null = null;
  for (const delay of ATTEMPT_DELAYS_MS) {
    if (delay) await wait(delay);
    try {
      status = await postOnce(url, body, { "content-type": "application/json", "user-agent": "store-webhooks/1.0", ...headers });
      if (status >= 200 && status < 300) return { at: new Date().toISOString(), ok: true, status, error: null };
      error = status >= 300 && status < 400 ? `The endpoint redirected (${status}); use the final URL.` : `The endpoint answered ${status}.`;
      if (status !== 429 && status < 500) break;
    } catch (err) {
      status = null;
      if (err instanceof PrivateAddressError) return failed("The URL doesn't point to a public address.");
      error = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "Timed out after 6 seconds." : "Couldn't reach the endpoint.";
    }
  }
  return failed(error ?? "Couldn't reach the endpoint.", status);
}

export function sendSlack(url: string, text: string): Promise<DeliveryStatus> {
  if (!isSlackWebhookUrl(url)) return Promise.resolve(failed("Not a Slack webhook URL."));
  return post(url, JSON.stringify({ text, unfurl_links: false }), {});
}

/** Standard Webhooks signature: HMAC-SHA256 of `{id}.{timestamp}.{body}` with the key after `whsec_`. */
export function signWebhook(secret: string, id: string, timestamp: string, body: string): string {
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

export function sendWebhook(
  endpoint: Pick<WebhookEndpoint, "url" | "secret">,
  id: string,
  type: IntegrationEventType,
  data: EventData,
  test = false,
): Promise<DeliveryStatus> {
  const urlError = webhookUrlError(endpoint.url);
  if (urlError) return Promise.resolve(failed(urlError));
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ id, type, createdAt: new Date().toISOString(), ...(test ? { test: true } : {}), data });
  return post(endpoint.url, body, {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": signWebhook(endpoint.secret, id, timestamp, body),
  });
}

/** Stamps the result unless the target was removed or replaced meanwhile. */
export async function recordDelivery(
  target: { slack: string } | { webhook: string; url: string },
  status: DeliveryStatus,
): Promise<void> {
  const ref = integrationsRef();
  await ref.firestore.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if ("slack" in target) {
      if (data?.slack?.url !== target.slack) return;
      tx.update(ref, { "slack.lastDelivery": status });
    } else {
      if (data?.webhooks?.[target.webhook]?.url !== target.url) return;
      tx.update(ref, { [`webhooks.${target.webhook}.lastDelivery`]: status });
    }
  });
}

function stamp(target: Parameters<typeof recordDelivery>[0]) {
  return (status: DeliveryStatus) =>
    recordDelivery(target, status).catch((err) => console.error("[integrations] couldn't record delivery", err));
}

async function deliverEvent(eventId: string, type: EventType, payload: EventPayload): Promise<void> {
  // Read fresh each time so a pause, URL change or rotated secret applies to the very next event.
  const settings = await getIntegrationSettings();
  const hooks = settings.webhooks.filter((w) => w.enabled);
  if (!settings.slack.url && hooks.length === 0) return;

  const types: IntegrationEventType[] = isIntegrationEvent(type) ? [type] : [];
  const { available, delta } = payload as { available?: unknown; delta?: unknown };
  if (
    type === "inventory.changed" &&
    typeof available === "number" &&
    typeof delta === "number" &&
    delta < 0 &&
    available <= settings.lowStockThreshold &&
    available - delta > settings.lowStockThreshold
  ) {
    types.push("inventory.low");
  }

  await Promise.allSettled(
    types.map(async (t) => {
      const slack = settings.slack.url && settings.slack.events.includes(t) ? settings.slack.url : null;
      const targets = hooks.filter((w) => w.events.includes(t));
      if (!slack && targets.length === 0) return;
      const data = await buildEventData(t, payload);
      if (!data) return;
      const id = t === type ? `evt_${eventId}` : `evt_${eventId}_low`;
      await Promise.allSettled([
        slack ? sendSlack(slack, slackText(t, data)).then(stamp({ slack })) : null,
        ...targets.map((w) => sendWebhook(w, id, t, data).then(stamp({ webhook: w.id, url: w.url }))),
      ]);
    }),
  );
}

/** Sends the event to Slack and webhook endpoints after the response; never throws. */
export function dispatchIntegrations(eventId: string, type: EventType, payload: EventPayload): void {
  if (!isAdminConfigured()) return;
  const run = () => deliverEvent(eventId, type, payload).catch((err) => console.error(`[integrations] ${type} delivery failed`, err));
  try {
    after(run);
  } catch {
    void run();
  }
}
