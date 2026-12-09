"use server";

import Stripe from "stripe";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreName } from "@/features/settings/server/loaders";
import type { ActionResult } from "@/features/settings/action-result";
import {
  RESTRICTED_KEY_RE,
  SECRET_KEY_RE,
  STRIPE_WEBHOOK_EVENTS,
  WEBHOOK_SECRET_RE,
} from "@/features/payments/constants";
import {
  deleteStripeConnection,
  getPaymentSettings,
  readStripeConnectionSecret,
  setStripeWebhookSecret,
  writeStripeConnection,
} from "@/features/payments/server/connection";
import {
  getStripeWebhookUrl,
  isLiveKey,
  probeRestrictedKey,
} from "@/features/payments/server/stripe-client";

// Matches by the stored endpoint id too, so a changed app URL doesn't leave the old endpoint behind.
async function removeEndpointsFor(stripe: Stripe, url: string): Promise<void> {
  const { webhookEndpointId } = await getPaymentSettings();
  const list = await stripe.webhookEndpoints.list({ limit: 100 });
  for (const ep of list.data) {
    if (ep.url === url || ep.id === webhookEndpointId) await stripe.webhookEndpoints.del(ep.id);
  }
}

export async function connectStripe(
  restrictedKeyInput: string,
): Promise<ActionResult<{ ready: boolean; accountName: string | null; webhookError: string | null }>> {
  await requirePermission("settings");
  const restrictedKey = restrictedKeyInput.trim();

  if (SECRET_KEY_RE.test(restrictedKey)) {
    return {
      ok: false,
      error:
        "That's a full secret key (sk_…). Create a restricted key (rk_…) with only the permissions listed, so this app can do no more than it needs.",
    };
  }
  if (!RESTRICTED_KEY_RE.test(restrictedKey)) {
    return { ok: false, error: "Enter a Stripe restricted key (rk_live_… or rk_test_…)." };
  }

  let probe;
  try {
    probe = await probeRestrictedKey(restrictedKey);
  } catch (err) {
    console.warn("Stripe key probe failed", err);
    return {
      ok: false,
      error:
        err instanceof Stripe.errors.StripeAuthenticationError
          ? "Stripe rejected that key. Check it was copied in full and hasn't been revoked."
          : "Couldn't reach Stripe with that key.",
    };
  }

  const webhookUrl = await getStripeWebhookUrl();
  let webhookSecret = "";
  let webhookEndpointId: string | null = null;
  let webhookError: string | null = null;

  // Stripe can't deliver to localhost, so local setups go straight to the manual path.
  if (/\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(webhookUrl)) {
    webhookError =
      "This store is running on localhost, so Stripe can't reach it. Run `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and paste the signing secret it prints.";
  } else {
    const stripe = new Stripe(restrictedKey);
    try {
      // A reconnect would otherwise leave an endpoint delivering to a secret we no longer hold.
      await removeEndpointsFor(stripe, webhookUrl).catch((err) =>
        console.warn("Stale Stripe endpoint cleanup skipped", err),
      );
      const endpoint = await stripe.webhookEndpoints.create({
        url: webhookUrl,
        enabled_events: [...STRIPE_WEBHOOK_EVENTS],
        description: `${await getStoreName()} store`,
      });
      webhookSecret = endpoint.secret ?? "";
      webhookEndpointId = endpoint.id;
      if (!webhookSecret) {
        webhookError =
          "Stripe created the endpoint but didn't return its signing secret. Open it in your Stripe Dashboard and paste the secret below.";
      }
    } catch (err) {
      webhookError =
        err instanceof Stripe.errors.StripePermissionError
          ? "The key can't create webhook endpoints. Add the Webhook Endpoints (Write) permission and reconnect, or create the endpoint by hand and paste its signing secret below."
          : `Stripe couldn't register the webhook: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  try {
    await writeStripeConnection(
      { restrictedKey, webhookSecret },
      {
        accountId: probe.accountId,
        accountName: probe.accountName,
        livemode: isLiveKey(restrictedKey),
        keyLast4: restrictedKey.slice(-4),
        webhookEndpointId,
      },
    );
  } catch (err) {
    console.error("Failed to store the Stripe connection", err);
    return { ok: false, error: "Couldn't save the connection. Check Firebase Admin is configured." };
  }

  return { ok: true, ready: webhookSecret.length > 0, accountName: probe.accountName, webhookError };
}

export async function saveStripeWebhookSecret(secretInput: string): Promise<ActionResult> {
  await requirePermission("settings");
  const secret = secretInput.trim();
  if (!(await readStripeConnectionSecret())) {
    return { ok: false, error: "Connect a restricted key first." };
  }
  if (!WEBHOOK_SECRET_RE.test(secret)) {
    return { ok: false, error: "That doesn't look like a signing secret (whsec_…)." };
  }
  try {
    await setStripeWebhookSecret(secret);
    return { ok: true };
  } catch (err) {
    console.error("Failed to save the webhook secret", err);
    return { ok: false, error: "Couldn't save the signing secret." };
  }
}

export async function disconnectStripe(): Promise<ActionResult> {
  await requirePermission("settings");
  const existing = await readStripeConnectionSecret();
  if (existing) {
    // Best effort: a revoked key must not block disconnecting.
    try {
      await removeEndpointsFor(new Stripe(existing.restrictedKey), await getStripeWebhookUrl());
    } catch (err) {
      console.warn("Stripe webhook endpoint cleanup failed", err);
    }
  }
  try {
    await deleteStripeConnection();
    return { ok: true };
  } catch (err) {
    console.error("Failed to delete the Stripe connection", err);
    return { ok: false, error: "Couldn't disconnect. Try again." };
  }
}
