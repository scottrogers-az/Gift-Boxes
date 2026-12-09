"use server";

import { isAdminConfigured } from "@/lib/firebase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { verifyEmailLink } from "@/lib/signed-link";
import { getSessionUser } from "@/features/staff/server/access";
import { getCustomerByEmail } from "@/features/customers/server/repo";
import type { MarketingConsentState } from "@/features/customers/types";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import {
  cleanEmail,
  confirmationValue,
  confirmSubscription,
  subscribeEmail,
  unsubscribeEmail,
} from "@/features/marketing/server/subscribe";

const HOUR = 60 * 60 * 1000;

/** What the storefront is told: "already subscribed" isn't revealed, so the form can't be used to look people up. */
export type PublicSubscribeOutcome = "subscribed" | "pending";

/** Storefront sign-up (newsletter section, popup). Public, so rate-limited per IP. */
export async function subscribeAction(
  rawEmail: unknown,
  formSource: unknown,
): Promise<ActionResult<{ outcome: PublicSubscribeOutcome }>> {
  const email = cleanEmail(rawEmail);
  if (!email) return { ok: false, error: "Enter a valid email address." };
  if (!isAdminConfigured()) return { ok: false, error: "Sign-ups aren't available yet. Please try again later." };
  if (!(await rateLimit(`subscribe:${await clientIp()}`, 10, HOUR))) {
    return { ok: false, error: "Too many sign-ups from your connection. Please try again later." };
  }
  try {
    const source = typeof formSource === "string" && formSource ? formSource.slice(0, 40) : "form";
    const outcome = await subscribeEmail(email, "form", { formSource: source });
    return { ok: true, outcome: outcome === "pending" ? "pending" : "subscribed" };
  } catch (err) {
    return actionError(err, "Sign-ups aren't available right now. Please try again later.");
  }
}

function linkEmail(rawEmail: unknown, signature: unknown): string | null {
  const email = cleanEmail(rawEmail);
  return email && typeof signature === "string" && verifyEmailLink("unsubscribe", email, signature) ? email : null;
}

/** The /unsubscribe page's button; the signed link is the proof of ownership. */
export async function unsubscribeAction(rawEmail: unknown, signature: unknown, campaignId?: unknown): Promise<ActionResult> {
  const email = linkEmail(rawEmail, signature);
  if (!email) return { ok: false, error: "This unsubscribe link isn't valid. Use the link in your latest email." };
  try {
    await unsubscribeEmail(email, "unsubscribe", typeof campaignId === "string" ? campaignId : null);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't unsubscribe you. Please try again.");
  }
}

/** The /subscribe/confirm page's button (a button, not the page load, so link scanners can't confirm). */
export async function confirmSubscriptionAction(rawEmail: unknown, requestedAt: unknown, signature: unknown): Promise<ActionResult> {
  const email = cleanEmail(rawEmail);
  const t = Number(requestedAt);
  const valid =
    email && Number.isFinite(t) && typeof signature === "string" && verifyEmailLink("confirm", confirmationValue(email, t), signature);
  if (!valid || !email || !isAdminConfigured()) return { ok: false, error: "This confirmation link isn't valid." };
  try {
    return (await confirmSubscription(email, t))
      ? { ok: true }
      : { ok: false, error: "This confirmation link has expired or was replaced by a newer one. Use the latest email, or sign up again." };
  } catch (err) {
    return actionError(err, "Couldn't confirm your subscription. Please try again.");
  }
}

/**
 * The /account toggle. Accounts aren't email-verified at signup, so an unverified session can
 * only opt in (under the same rules as the storefront form); reading and opting out need a
 * verified email, or anyone could create an account with a shopper's address to change it.
 */
export async function getMyEmailMarketingAction(): Promise<ActionResult<{ state: MarketingConsentState | null; verified: boolean }>> {
  const user = await getSessionUser();
  if (!user?.email || !isAdminConfigured()) return { ok: false, error: "Sign in to manage email preferences." };
  if (!user.emailVerified) return { ok: true, state: null, verified: false };
  try {
    const customer = await getCustomerByEmail(user.email);
    return { ok: true, state: customer?.emailMarketingConsent.state ?? "not_subscribed", verified: true };
  } catch (err) {
    return actionError(err, "Couldn't load your email preferences.");
  }
}

export async function setMyEmailMarketingAction(subscribed: unknown): Promise<ActionResult<{ state: MarketingConsentState }>> {
  const user = await getSessionUser();
  const email = cleanEmail(user?.email);
  if (!email || !isAdminConfigured()) return { ok: false, error: "Sign in to manage email preferences." };
  try {
    if (subscribed === true) {
      const outcome = await subscribeEmail(email, "account");
      return { ok: true, state: outcome === "pending" ? "pending" : "subscribed" };
    }
    if (!user?.emailVerified) {
      return { ok: false, error: "To unsubscribe, use the link at the bottom of any of our marketing emails." };
    }
    await unsubscribeEmail(email, "account");
    return { ok: true, state: "unsubscribed" };
  } catch (err) {
    return actionError(err, "Couldn't save your email preferences.");
  }
}
