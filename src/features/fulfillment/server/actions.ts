"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { emitEvent } from "@/lib/events/emit";
import { requirePermission } from "@/features/staff/server/access";
import type { ActionResult } from "@/features/settings/action-result";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import {
  ModelChangedError,
  commitFulfillment,
  getFulfillmentModel,
  readSupplierConnection,
  type SupplierConnection,
} from "@/features/fulfillment/server/settings";
import {
  SwitchBlockedError,
  archiveLiveProducts,
  canSwitch,
  getSwitchBlockers,
  switchGuard,
} from "@/features/fulfillment/server/switch";
import { SupplierApiError } from "@/features/fulfillment/providers/types";
import { connectCj, registerCjWebhook, unregisterCjWebhook } from "@/features/fulfillment/providers/cj";
import { connectPrintful, registerPrintfulWebhook, removePrintfulWebhook } from "@/features/fulfillment/providers/printful";
import { isSupplierProvider, type SupplierOrderMode, type SupplierProvider } from "@/features/fulfillment/types";
import { ensureQStashSchedules } from "@/features/jobs/server/schedules";

const SWITCH_BLOCKED = new SwitchBlockedError().message;

async function supplierWebhookUrl(provider: SupplierProvider, secret: string): Promise<string> {
  return `${await getAppUrl()}/api/webhooks/suppliers/${provider}/${secret}`;
}

function isLocalUrl(url: string): boolean {
  return /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
}

function describe(err: unknown, fallback: string): string {
  if (err instanceof SupplierApiError || err instanceof SwitchBlockedError || err instanceof ModelChangedError) {
    return err.message;
  }
  console.error(err);
  return fallback;
}

// Best effort: a revoked key must not block reconnecting or switching.
async function removeWebhook(connection: SupplierConnection | null): Promise<void> {
  if (!connection) return;
  try {
    if (connection.provider === "cj") await unregisterCjWebhook(connection.credentials);
    else await removePrintfulWebhook(connection.credentials);
  } catch (err) {
    console.warn("Supplier webhook cleanup failed", err);
  }
}

export async function connectSupplier(
  providerInput: unknown,
  keyInput: unknown,
): Promise<ActionResult<{ accountName: string | null; webhookError: string | null }>> {
  await requirePermission("settings");
  if (!isSupplierProvider(providerInput)) return { ok: false, error: "Unknown supplier." };
  const provider = providerInput;
  const key = typeof keyInput === "string" ? keyInput.trim() : "";
  if (key.length < 8 || key.length > 500) return { ok: false, error: "Enter the key from your supplier account." };

  const current = await getFulfillmentModel();
  if (current !== provider && !canSwitch(await getSwitchBlockers())) return { ok: false, error: SWITCH_BLOCKED };

  const webhookSecret = randomBytes(24).toString("hex");
  const webhookUrl = await supplierWebhookUrl(provider, webhookSecret);
  let connection: SupplierConnection;
  let accountName: string | null;
  try {
    if (provider === "cj") {
      const result = await connectCj(key);
      connection = { provider, credentials: result.credentials, webhookSecret };
      accountName = result.accountName;
    } else {
      const result = await connectPrintful(key);
      connection = { provider, credentials: result.credentials, webhookSecret };
      accountName = result.accountName;
    }
  } catch (err) {
    return { ok: false, error: describe(err, "Couldn't reach the supplier with that key.") };
  }

  const previous = await readSupplierConnection();
  let webhookError: string | null = null;
  if (isLocalUrl(webhookUrl)) {
    webhookError =
      "This store runs on localhost, so the supplier can't send it tracking updates. Reconnect from the deployed store to turn them on.";
  } else {
    // Registering replaces the supplier's single webhook, so a reconnect to the same supplier needs no removal.
    try {
      if (connection.provider === "cj") await registerCjWebhook(connection.credentials, webhookUrl);
      else await registerPrintfulWebhook(connection.credentials, webhookUrl);
    } catch (err) {
      webhookError = `Tracking updates aren't set up: ${describe(err, "the supplier rejected the webhook.")}`;
    }
  }

  try {
    await commitFulfillment(
      {
        model: provider,
        accountName,
        keyLast4: key.slice(-4),
        webhookReady: webhookError === null,
        connectedAt: new Date().toISOString(),
      },
      connection,
      switchGuard(provider),
    );
  } catch (err) {
    return { ok: false, error: describe(err, "Couldn't save the connection. Check Firebase Admin is configured.") };
  }
  if (previous && previous.provider !== provider) await removeWebhook(previous);
  after(() => ensureQStashSchedules());
  return { ok: true, accountName, webhookError };
}

export async function switchToOwnInventory(): Promise<ActionResult> {
  await requirePermission("settings");
  if ((await getFulfillmentModel()) === "own") return { ok: true };
  const previous = await readSupplierConnection();
  try {
    await commitFulfillment(
      { model: "own", accountName: null, keyLast4: null, webhookReady: false, connectedAt: null },
      null,
      switchGuard("own"),
    );
  } catch (err) {
    return { ok: false, error: describe(err, "Couldn't switch. Try again.") };
  }
  await removeWebhook(previous);
  after(() => ensureQStashSchedules());
  return { ok: true };
}

export async function archiveProductsToSwitch(): Promise<ActionResult<{ archived: number }>> {
  await requirePermission("settings");
  await requirePermission("products");
  try {
    const archived = await archiveLiveProducts();
    await Promise.all(
      archived.map((productId) => emitEvent("product.updated", { productId, action: "status", status: "archived" })),
    );
    return { ok: true, archived: archived.length };
  } catch (err) {
    return { ok: false, error: describe(err, "Couldn't archive the products. Try again.") };
  }
}

export async function saveSupplierOrderMode(mode: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  if (mode !== "review" && mode !== "auto") return { ok: false, error: "Unknown option." };
  try {
    await commitFulfillment({ orderMode: mode as SupplierOrderMode });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describe(err, "Couldn't save. Try again.") };
  }
}
