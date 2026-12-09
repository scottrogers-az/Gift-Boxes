import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import { signEmailLink } from "@/lib/signed-link";
import { rateLimit } from "@/lib/rate-limit";
import { getConfiguredAppUrl } from "@/features/payments/server/stripe-client";
import { confirmEmailConsent, getCustomerByEmail, setEmailConsent } from "@/features/customers/server/repo";
import type { ConsentSource } from "@/features/customers/types";
import { isEmailConfigured, sendNotification } from "@/features/notifications/server/send";
import { getMarketingEmailSettings } from "@/features/marketing/server/email-settings";
import { suppressEmail } from "@/features/marketing/server/suppressions";
import { recordCampaignUnsubscribe } from "@/features/email/server/events";
import { triggerWelcome } from "@/features/email/server/automations";

export { cleanEmail } from "@/features/marketing/email-address";

export type SubscribeOutcome = "subscribed" | "already_subscribed" | "pending";

const CONFIRM_EMAIL_INTERVAL_MS = 10 * 60 * 1000;

function newsletterDoc(email: string) {
  return getAdminDb().collection("subscribers").doc(email.replace(/[^a-z0-9]/g, "_"));
}

// The legacy newsletter list (Marketing → Newsletter subscribers + CSV export) holds only people
// who are actually subscribed: added on subscribe, removed on unsubscribe.
async function addToNewsletterList(email: string, source: string): Promise<void> {
  await newsletterDoc(email)
    .create({ email, source: source.slice(0, 40), createdAt: new Date() })
    .catch(() => {});
}

/** The value a confirmation link signs: the address plus the request it belongs to. */
export function confirmationValue(email: string, requestedAtMs: number): string {
  return `${email}|${requestedAtMs}`;
}

/**
 * Requests confirmation and sends the double opt-in email, at most once per address every 10
 * minutes so the form can't flood someone's inbox. The request is only re-stamped when an email
 * actually goes out, and each link carries its request time, so a link only works for the latest
 * email sent. Links use the configured app URL, never a request's host header. A failed send
 * leaves them unconfirmed.
 */
async function requestConfirmation(email: string, source: ConsentSource, names: { firstName?: string | null; lastName?: string | null }): Promise<void> {
  const appUrl = getConfiguredAppUrl();
  if (!appUrl) throw new Error("Confirmation links need NEXT_PUBLIC_APP_URL.");
  const sendNow = await rateLimit(`confirm-email:${email}`, 1, CONFIRM_EMAIL_INTERVAL_MS);
  const result = await setEmailConsent({ email, state: "pending", source, ...names, keepIfUnsubscribed: true, confirmationRequested: sendNow });
  if (!sendNow || !result.confirmationRequestedAt) return;
  const t = Date.parse(result.confirmationRequestedAt);
  const s = signEmailLink("confirm", confirmationValue(email, t));
  if (!s) {
    console.error("[marketing] confirmation link needs COOKIE_SECRET_CURRENT");
    return;
  }
  const url = `${appUrl}/subscribe/confirm?e=${encodeURIComponent(email)}&t=${t}&s=${s}`;
  const sent = await sendNotification({ id: "marketing_confirmation", to: email, vars: { "confirm.url": url }, force: true });
  if (!sent.sent) console.error("[marketing] confirmation email not sent", sent.reason);
}

/**
 * Opts someone in from a storefront form, the account page, signup or the checkout checkbox.
 * These don't prove the person owns the address, so a confirmation email is required when double
 * opt-in is on, or when they previously unsubscribed here (an opt-in box can't undo an
 * unsubscribe on its own). Until they confirm they're `pending` (or stay `unsubscribed`). It never
 * fails open. `welcome: false` skips the welcome automation (checkout opt-ins, as in Shopify).
 */
export async function subscribeEmail(
  email: string,
  source: ConsentSource,
  options: { formSource?: string; firstName?: string | null; lastName?: string | null; welcome?: boolean } = {},
): Promise<SubscribeOutcome> {
  const names = { firstName: options.firstName, lastName: options.lastName };
  const [settings, existing] = await Promise.all([getMarketingEmailSettings(), getCustomerByEmail(email)]);
  const previous = existing?.emailMarketingConsent.state ?? null;
  if (previous === "subscribed") return "already_subscribed";

  if (!settings.doubleOptIn && previous !== "unsubscribed") {
    // keepIfUnsubscribed: an unsubscribe that lands between the read above and this write wins.
    const result = await setEmailConsent({ email, state: "subscribed", source, ...names, keepIfUnsubscribed: true });
    if (result.previous !== "unsubscribed") {
      await addToNewsletterList(email, options.formSource ?? source);
      if (options.welcome !== false) await triggerWelcome(email);
      return "subscribed";
    }
  }

  if (!isEmailConfigured()) throw new Error("Confirmation email can't be sent: Resend isn't configured.");
  await requestConfirmation(email, source, names);
  return "pending";
}

/** The double opt-in link's button: only the link from the latest confirmation email works. */
export async function confirmSubscription(email: string, requestedAtMs: number): Promise<boolean> {
  const confirmed = await confirmEmailConsent(email, requestedAtMs);
  if (confirmed) {
    await addToNewsletterList(email, "confirmed");
    await triggerWelcome(email);
  }
  return confirmed;
}

/**
 * Opts someone out (signed link, one-click header, verified account): consent becomes
 * `unsubscribed`, the unsubscribe is recorded in `emailSuppressions`, and they leave the
 * newsletter list.
 */
export async function unsubscribeEmail(email: string, source: ConsentSource = "unsubscribe", campaignId?: string | null): Promise<void> {
  const campaign = campaignId && /^[A-Za-z0-9]{1,64}$/.test(campaignId) ? campaignId : null;
  await setEmailConsent({ email, state: "unsubscribed", source });
  await suppressEmail(email, "unsubscribed", campaign);
  await newsletterDoc(email).delete();
  if (campaign) await recordCampaignUnsubscribe(campaign, email);
}
