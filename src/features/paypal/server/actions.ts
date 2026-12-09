"use server";

import { revalidatePath } from "next/cache";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import { PAYPAL_WEBHOOK_EVENTS, PAYPAL_WEBHOOK_PATH } from "@/features/paypal/constants";
import {
  deletePaypalConnection,
  getPaypalSettings,
  readPaypalCredentials,
  setPaypalEnabled,
  writePaypalConnection,
} from "@/features/paypal/server/connection";
import { PaypalApiError, createWebhook, deleteWebhooksFor, detectEnv } from "@/features/paypal/server/client";

const PATH = "/admin/settings/payments";

async function guard(): Promise<string | null> {
  await requirePermission("settings");
  return isAdminConfigured() ? null : "Firebase Admin isn't configured.";
}

/**
 * Checks the REST app credentials against PayPal (live first, then sandbox) and registers the webhook
 * that keeps refunds, disputes and delayed payments in step. Connecting doesn't switch PayPal on.
 */
export async function connectPaypalAction(input: {
  clientId: string;
  clientSecret: string;
}): Promise<ActionResult<{ env: "live" | "sandbox"; webhookError: string | null }>> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  const clientId = String(input?.clientId ?? "").trim();
  const clientSecret = String(input?.clientSecret ?? "").trim();
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(clientId) || !/^[A-Za-z0-9_-]{20,128}$/.test(clientSecret)) {
    return { ok: false, error: "Paste the Client ID and Secret from your PayPal REST app." };
  }
  try {
    const env = await detectEnv(clientId, clientSecret);
    if (!env) return { ok: false, error: "PayPal rejected those credentials. Check both were copied in full." };

    const url = `${await getAppUrl()}${PAYPAL_WEBHOOK_PATH}`;
    const previous = await readPaypalCredentials();
    let webhookId: string | null = null;
    let webhookError: string | null = null;
    if (!url.startsWith("https://")) {
      webhookError = "PayPal only sends webhooks to https addresses, so refunds and disputes made in PayPal won't sync here. Checkout still works.";
    } else {
      const creds = { clientId, clientSecret, env };
      try {
        // The previous app's webhook would otherwise keep delivering events signed for a webhook id we no longer hold.
        const sameApp = previous?.clientId === clientId && previous.env === env;
        const skip = (err: unknown) => console.warn("Stale PayPal webhook cleanup skipped", err);
        if (previous && !sameApp) await deleteWebhooksFor(previous, url, previous.webhookId).catch(skip);
        await deleteWebhooksFor(creds, url, sameApp ? (previous?.webhookId ?? null) : null).catch(skip);
        webhookId = await createWebhook(creds, url, PAYPAL_WEBHOOK_EVENTS);
      } catch (err) {
        console.warn("PayPal webhook registration failed", err);
        webhookError =
          err instanceof PaypalApiError && err.issue === "WEBHOOK_NUMBER_LIMIT_EXCEEDED"
            ? "Your PayPal app already has the most webhooks it can hold. Delete an unused one in the PayPal developer dashboard, then connect again."
            : "Couldn't register the PayPal webhook, so refunds and disputes made in PayPal won't sync here. Checkout still works.";
      }
    }
    const { enabled } = await getPaypalSettings();
    await writePaypalConnection({ clientId, clientSecret, env, webhookId }, enabled);
    revalidatePath(PATH);
    return { ok: true, env, webhookError };
  } catch (err) {
    return actionError(err, "Couldn't reach PayPal. Try again.");
  }
}

export async function setPaypalEnabledAction(enabled: boolean): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    if (enabled && !(await getPaypalSettings()).connected) return { ok: false, error: "Connect PayPal first." };
    await setPaypalEnabled(enabled === true);
    revalidatePath(PATH);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function disconnectPaypalAction(): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return { ok: false, error: blocked };
  try {
    const creds = await readPaypalCredentials();
    if (creds?.webhookId) {
      await deleteWebhooksFor(creds, `${await getAppUrl()}${PAYPAL_WEBHOOK_PATH}`, creds.webhookId).catch((err) =>
        console.warn("PayPal webhook removal skipped", err),
      );
    }
    await deletePaypalConnection();
    revalidatePath(PATH);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}
