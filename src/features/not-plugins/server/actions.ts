"use server";

import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import {
  actionError,
  type ActionResult,
} from "@/features/settings/action-result";
import {
  backInStockSettingsDoc,
  freeShippingBarSettingsDoc,
  productBadgeSettingsDoc,
  quantityBreakSettingsDoc,
  reviewRequestSettingsDoc,
  stickyCartSettingsDoc,
} from "@/features/not-plugins/server/settings";
import {
  sendBackInStockAlerts,
  type BackInStockRun,
} from "@/features/not-plugins/server/back-in-stock";
import { ensureQStashSchedules } from "@/features/jobs/server/schedules";
import { tierProblem } from "@/features/not-plugins/quantity-breaks";
import {
  sendDueReviewRequests,
  type ReviewRequestRun,
} from "@/features/reviews/server/requests";

export async function saveStickyCartAction(
  input: unknown
): Promise<ActionResult> {
  await requirePermission("marketing");
  if (!isAdminConfigured())
    return { ok: false, error: "Firebase Admin isn't configured." };
  try {
    await stickyCartSettingsDoc.save(input);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function saveReviewRequestsAction(
  input: unknown
): Promise<ActionResult> {
  await requirePermission("marketing");
  if (!isAdminConfigured())
    return { ok: false, error: "Firebase Admin isn't configured." };
  try {
    await reviewRequestSettingsDoc.save(input);
    // Adds or removes the daily "review-requests" QStash schedule to match.
    await ensureQStashSchedules();
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

// Stays inside a server action's time limit; the button can be pressed again for the rest.
const MANUAL_BUDGET_MS = 50_000;

export async function sendDueReviewRequestsAction(): Promise<
  ActionResult<{ run: ReviewRequestRun }>
> {
  await requirePermission("marketing");
  try {
    return {
      ok: true,
      run: await sendDueReviewRequests(Date.now() + MANUAL_BUDGET_MS),
    };
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("NEXT_PUBLIC_APP_URL")
        ? err.message
        : "Couldn't send review requests.";
    return actionError(err, message);
  }
}

// Quantity breaks change prices, so they need the same permission as discount codes.
export async function saveQuantityBreaksAction(
  input: unknown
): Promise<ActionResult> {
  await requirePermission("discounts");
  if (!isAdminConfigured())
    return { ok: false, error: "Firebase Admin isn't configured." };
  const raw = (input ?? {}) as { enabled?: unknown; tiers?: unknown };
  const problem = tierProblem(raw.tiers);
  if (
    problem &&
    (raw.enabled === true || (Array.isArray(raw.tiers) && raw.tiers.length > 0))
  )
    return { ok: false, error: problem };
  try {
    await quantityBreakSettingsDoc.save(input);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

async function saveSettings(
  save: (input: unknown) => Promise<unknown>,
  input: unknown
): Promise<ActionResult> {
  await requirePermission("marketing");
  if (!isAdminConfigured())
    return { ok: false, error: "Firebase Admin isn't configured." };
  try {
    await save(input);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function saveFreeShippingBarAction(
  input: unknown
): Promise<ActionResult> {
  return saveSettings(freeShippingBarSettingsDoc.save, input);
}

export async function saveProductBadgesAction(
  input: unknown
): Promise<ActionResult> {
  return saveSettings(productBadgeSettingsDoc.save, input);
}

export async function saveBackInStockAction(
  input: unknown
): Promise<ActionResult> {
  return saveSettings(async (value) => {
    await backInStockSettingsDoc.save(value);
    // Adds or removes the hourly "back-in-stock" QStash schedule to match.
    await ensureQStashSchedules();
  }, input);
}

export async function sendBackInStockAlertsAction(): Promise<
  ActionResult<{ run: BackInStockRun }>
> {
  await requirePermission("marketing");
  try {
    return {
      ok: true,
      run: await sendBackInStockAlerts(Date.now() + MANUAL_BUDGET_MS),
    };
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("NEXT_PUBLIC_APP_URL")
        ? err.message
        : "Couldn't send back-in-stock alerts.";
    return actionError(err, message);
  }
}
