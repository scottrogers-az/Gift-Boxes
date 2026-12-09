import "server-only";

import { after } from "next/server";
import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import type Stripe from "stripe";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getResend } from "@/lib/resend/client";
import { formatMoney } from "@/lib/money";
import { emailLinkUrl, signEmailLink } from "@/lib/signed-link";
import { getQStash, publicAppUrl } from "@/lib/qstash/client";
import { customerIdForEmail, getCustomerByEmail } from "@/features/customers/server/repo";
import { getSenderIdentity, isEmailConfigured } from "@/features/notifications/server/send";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { getCheckout } from "@/features/checkout/server/checkouts";
import { isHardSuppressed } from "@/features/marketing/server/suppressions";
import { cleanEmail } from "@/features/marketing/email-address";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { AUTOMATIONS, normalizeAutomationSettings, type AutomationSettings, type AutomationType } from "@/features/email/automations";
import { personalize, renderEmail } from "@/features/email/render";
import { campaignIssues } from "@/features/email/review";
import { buildBaseContext, campaignLinkParams, themeBrandSettings } from "@/features/email/server/context";
import { campaignsCol, createCampaign, getCampaign } from "@/features/email/server/repo";
import type { EmailCampaign } from "@/features/email/types";

export const AUTOMATION_SEND_PATH = "/api/email/automation-send";
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const STALE_SENDING_MS = 2 * 60 * 1000;

function automationRef(type: AutomationType) {
  return getAdminDb().collection("emailAutomations").doc(type);
}

function sendRef(type: AutomationType, sendId: string) {
  return automationRef(type).collection("sends").doc(sendId);
}

/** Fixed per automation, so two first visits can't create two emails. */
function automationCampaignId(type: AutomationType): string {
  return `auto${type.replace(/_/g, "")}`;
}

export interface Automation {
  type: AutomationType;
  settings: AutomationSettings;
  campaign: EmailCampaign;
}

/**
 * An automation's settings and its email (a campaign marked with the automation, edited in the
 * normal email editor and never sent as a campaign). The email is created from the starter
 * design the first time.
 */
export async function ensureAutomation(type: AutomationType, createdBy: string | null): Promise<Automation> {
  const snap = await automationRef(type).get();
  const settings = normalizeAutomationSettings(type, snap.data());
  const campaignId = automationCampaignId(type);
  let campaign = await getCampaign(campaignId);
  if (!campaign) {
    const meta = AUTOMATIONS[type];
    const design = { ...meta.design(), settings: await themeBrandSettings() };
    await createCampaign({ id: campaignId, name: meta.title, subject: meta.subject, design, createdBy, automation: type }).catch(() => {});
    campaign = (await getCampaign(campaignId))!;
  }
  if (!snap.exists) await automationRef(type).set(settings, { merge: true });
  return { type, settings, campaign };
}

export async function saveAutomationSettings(type: AutomationType, raw: unknown): Promise<AutomationSettings> {
  const settings = normalizeAutomationSettings(type, raw);
  await automationRef(type).set(settings, { merge: true });
  return settings;
}

async function loadAutomation(type: AutomationType): Promise<{ settings: AutomationSettings; campaign: EmailCampaign } | null> {
  const snap = await automationRef(type).get();
  if (!snap.exists) return null;
  const campaign = await getCampaign(automationCampaignId(type));
  return campaign ? { settings: normalizeAutomationSettings(type, snap.data()), campaign } : null;
}

/** Creates the send once, or re-arms one that failed earlier. True when it should be queued. */
async function claimTrigger(ref: DocumentReference, data: Record<string, unknown>): Promise<boolean> {
  return getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.create(ref, { ...data, status: "pending", createdAt: new Date().toISOString() });
      return true;
    }
    if (snap.get("status") !== "failed") return false;
    tx.update(ref, { status: "pending", lastError: null });
    return true;
  });
}

/**
 * Queues a send for later with QStash, or sends now (no delay) when QStash isn't set up. A send
 * that can't be queued is marked failed, so the next trigger (or Stripe's webhook retry) re-arms it.
 */
async function queueSend(type: AutomationType, sendId: string, delayMinutes: number): Promise<void> {
  const ref = sendRef(type, sendId);
  try {
    if (await isQStashVerified()) {
      const client = getQStash();
      const appUrl = await publicAppUrl();
      if (!client || !appUrl) throw new Error("QStash isn't reachable.");
      await client.publishJSON({
        url: `${appUrl}${AUTOMATION_SEND_PATH}`,
        body: { type, sendId },
        delay: delayMinutes * 60,
        retries: 3,
        deduplicationId: `auto-${type}-${sendId}-${Date.now()}`,
      });
      return;
    }
    if (delayMinutes > 0) {
      await ref.update({ status: "skipped", reason: "Delayed automations need QStash." });
      return;
    }
  } catch (err) {
    await ref.update({ status: "failed", lastError: err instanceof Error ? err.message.slice(0, 300) : "Couldn't queue" });
    throw err;
  }
  // No QStash: send from this request. There's no retry here, so a failure is marked failed.
  after(async () => {
    try {
      await sendAutomationEmail(type, sendId);
    } catch (err) {
      console.error("[automation] send failed", err);
      await ref.update({ status: "failed" }).catch(() => {});
    }
  });
}

/** Welcome email for a new subscriber: once per person (a failed one is retried on the next trigger). Never throws. */
export async function triggerWelcome(email: string): Promise<void> {
  try {
    if (!isAdminConfigured() || !isEmailConfigured()) return;
    const automation = await loadAutomation("welcome");
    if (!automation?.settings.enabled) return;
    const sendId = customerIdForEmail(email);
    if (await claimTrigger(sendRef("welcome", sendId), { email })) await queueSend("welcome", sendId, automation.settings.delayMinutes);
  } catch (err) {
    console.error("[automation] welcome trigger failed", err);
  }
}

/**
 * checkout.session.expired: queues the abandoned checkout email, once per checkout. A checkout the
 * shopper replaced with a newer one (`supersededAt`) isn't abandoned. Only checkouts with a known
 * email qualify: the signed-in shopper's, since Stripe leaves the email off expired sessions
 * unless promotional consent was collected.
 */
export async function scheduleAbandonedCheckout(session: Stripe.Checkout.Session): Promise<void> {
  const checkoutId = session.metadata?.checkoutId;
  if (!checkoutId || !isAdminConfigured() || !isEmailConfigured()) return;
  const automation = await loadAutomation("abandoned_checkout");
  if (!automation?.settings.enabled) return;
  const checkout = await getCheckout(checkoutId);
  if (!checkout || checkout.status === "completed" || checkout.supersededAt || checkout.lines.length === 0) return;
  const email = cleanEmail(session.customer_details?.email ?? checkout.email);
  if (!email) return;
  if (await claimTrigger(sendRef("abandoned_checkout", checkoutId), { email, checkoutId })) {
    await queueSend("abandoned_checkout", checkoutId, automation.settings.delayMinutes);
  }
}

class SkipSend extends Error {}

export type SendOutcome = "done" | "busy";

/**
 * Sends one automation email after re-checking everything at send time: the automation is on
 * and its email passes the review checklist, the person is still subscribed (or, for abandoned
 * checkouts set to "all", hasn't unsubscribed) and not suppressed, and for abandoned checkouts the
 * checkout wasn't completed or replaced, they haven't ordered since, and they haven't had one in
 * the last 7 days (reserved in a transaction, so overlapping sends can't both pass). "busy" means
 * another attempt holds the claim; the QStash route answers 503 so it retries. The Resend
 * idempotency key makes a retried send safe.
 */
export async function sendAutomationEmail(type: AutomationType, sendId: string): Promise<SendOutcome> {
  const ref = sendRef(type, sendId);
  const claim = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const status = snap.get("status");
    if (status === "sending" && Date.now() - (Number(snap.get("claimedAt")) || 0) <= STALE_SENDING_MS) return "busy" as const;
    if (status !== "pending" && status !== "sending") return null;
    tx.update(ref, { status: "sending", claimedAt: Date.now() });
    return snap.data() as { email: string; checkoutId?: string };
  });
  if (claim === "busy") return "busy";
  if (!claim) return "done";

  let sent = false;
  let reservedRecent: DocumentReference | null = null;
  try {
    const automation = await loadAutomation(type);
    if (!automation?.settings.enabled) throw new SkipSend("Automation is off.");
    const { settings, campaign } = automation;
    if (campaignIssues(campaign).length > 0) throw new SkipSend("The email isn't ready (it fails the review checklist).");
    const email = claim.email;
    const customer = await getCustomerByEmail(email);
    const consent = customer?.emailMarketingConsent.state ?? "not_subscribed";
    const allowed = type === "abandoned_checkout" && settings.sendTo === "all" ? consent !== "unsubscribed" : consent === "subscribed";
    if (!allowed) throw new SkipSend("Not subscribed.");
    if (await isHardSuppressed(email)) throw new SkipSend("Address is suppressed.");

    const [store, sender] = await Promise.all([getStoreSettings(), getSenderIdentity()]);
    const resend = getResend();
    if (!resend || !sender) throw new Error("Resend isn't configured.");
    const base = await buildBaseContext(campaign.design);

    let cart = null;
    if (type === "abandoned_checkout") {
      const checkout = claim.checkoutId ? await getCheckout(claim.checkoutId) : null;
      if (!checkout || checkout.status === "completed") throw new SkipSend("Checkout was completed.");
      if (checkout.supersededAt) throw new SkipSend("Checkout was replaced by a newer one.");
      if (customer?.lastOrderAt && customer.lastOrderAt > checkout.createdAt) throw new SkipSend("Ordered since.");
      const key = signEmailLink("recover", checkout.id);
      if (!key) throw new Error("Recovery links need COOKIE_SECRET_CURRENT.");
      const recentRef = automationRef(type).collection("recent").doc(customerIdForEmail(email));
      const reserved = await getAdminDb().runTransaction(async (tx) => {
        const recent = await tx.get(recentRef);
        const last = Date.parse(String(recent.get("lastSentAt") ?? ""));
        if (recent.get("sendId") !== sendId && Number.isFinite(last) && Date.now() - last < RECENT_WINDOW_MS) return false;
        tx.set(recentRef, { lastSentAt: new Date().toISOString(), sendId });
        return true;
      });
      if (!reserved) throw new SkipSend("Reminded in the last 7 days.");
      reservedRecent = recentRef;
      cart = {
        lines: checkout.lines.map((l) => ({
          title: l.title,
          variantTitle: l.variantTitle,
          quantity: l.quantity,
          price: formatMoney(l.price * l.quantity, checkout.currencyCode),
          imageSrc: l.imageSrc,
        })),
        recoveryUrl: `${base.appUrl}/cart/recover/${checkout.id}?k=${key}`,
      };
    }

    const address = customer?.addresses.find((a) => a.id === customer.defaultAddressId) ?? customer?.addresses[0];
    const vars = {
      first_name: customer?.firstName ?? "",
      last_name: customer?.lastName ?? "",
      email,
      city: address?.city ?? "",
      province: address?.province ?? "",
      country: address?.country ?? "",
      shop_name: store.name,
    };
    const signature = signEmailLink("unsubscribe", email);
    const { html, text } = renderEmail(campaign.design, {
      ...base,
      vars,
      unsubscribeUrl: emailLinkUrl(base.appUrl, "/unsubscribe", "unsubscribe", email),
      linkParams: campaignLinkParams(campaign),
      previewText: campaign.previewText,
      cart,
    });
    const { data, error } = await resend.emails.send(
      {
        from: sender.from,
        to: email,
        subject: personalize(campaign.subject, vars).slice(0, 200),
        html,
        text,
        ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
        ...(signature
          ? {
              headers: {
                "List-Unsubscribe": `<${base.appUrl}/api/email/unsubscribe?e=${encodeURIComponent(email)}&s=${signature}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              },
            }
          : {}),
        // The campaign tag lets Resend's webhook turn bounces and complaints into suppressions.
        tags: [
          { name: "campaign", value: campaign.id },
          { name: "automation", value: type },
        ],
      },
      { idempotencyKey: `auto-${type}-${sendId}` },
    );
    if (error) throw new Error(error.message);
    sent = true;
    await ref.update({ status: "sent", resendId: data?.id ?? null, sentAt: new Date().toISOString() });
    await campaignsCol()
      .doc(campaign.id)
      .update({ "stats.sent": FieldValue.increment(1), "stats.recipients": FieldValue.increment(1) });
    return "done";
  } catch (err) {
    if (sent) {
      // The email went out; only bookkeeping failed, so don't put it back up for sending.
      console.error("[automation] post-send update failed", err);
      return "done";
    }
    if (err instanceof SkipSend) {
      await ref.update({ status: "skipped", reason: err.message });
      return "done";
    }
    // The reminder didn't go out, so it doesn't count towards the 7-day limit.
    if (reservedRecent) {
      const slot = reservedRecent;
      await getAdminDb()
        .runTransaction(async (tx) => {
          if ((await tx.get(slot)).get("sendId") === sendId) tx.delete(slot);
        })
        .catch(() => {});
    }
    // Back to pending so QStash's retry (same idempotency key) can try again.
    await ref.update({ status: "pending", lastError: err instanceof Error ? err.message.slice(0, 300) : "Send failed" });
    throw err;
  }
}
