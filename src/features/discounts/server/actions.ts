"use server";

import { requirePermission } from "@/features/staff/server/access";
import { getStoreStripe } from "@/features/payments/server/stripe-client";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { normalizeDiscountInput, type DiscountInput } from "@/features/discounts/validate";
import type { DiscountCode } from "@/features/discounts/types";
import {
  deleteDiscount,
  getDiscount,
  isDiscountCodeTaken,
  newDiscountId,
  saveDiscount,
  type StripeDiscountRefs,
} from "@/features/discounts/server/repo";
import { removeDiscountFromStripe, syncDiscountToStripe } from "@/features/discounts/server/stripe-sync";

type DiscountActionResult = ActionResult<{ id: string; warning?: string }>;

const STRIPE_SYNC_WARNING =
  "Saved, but the code couldn't be added to Stripe. It still works through your store's checkout.";

async function syncToStripe(
  id: string,
  input: DiscountInput,
  usageCount: number,
): Promise<{ refs: StripeDiscountRefs; warning?: string }> {
  const empty: StripeDiscountRefs = { stripeCouponId: null, stripePromotionCodeId: null, stripePromotionPending: false };
  const stripe = await getStoreStripe();
  if (!stripe) return { refs: empty };
  try {
    const { currencyCode } = await getStoreSettings();
    return { refs: await syncDiscountToStripe(stripe, { ...input, id, usageCount, createdAt: "", updatedAt: "" }, currencyCode) };
  } catch (err) {
    console.error("Discount Stripe sync failed", err);
    return { refs: empty, warning: STRIPE_SYNC_WARNING };
  }
}

async function unsyncFromStripe(discount: DiscountCode): Promise<void> {
  if (!discount.stripeCouponId && !discount.stripePromotionCodeId) return;
  const stripe = await getStoreStripe();
  if (stripe) await removeDiscountFromStripe(stripe, discount);
}

export async function createDiscountAction(input: unknown): Promise<DiscountActionResult> {
  await requirePermission("discounts");
  const parsed = normalizeDiscountInput(input);
  if (!parsed.ok) return parsed;
  try {
    if (await isDiscountCodeTaken(parsed.value.code)) {
      return { ok: false, error: "A discount with this code already exists." };
    }
    const id = newDiscountId();
    const { refs, warning } = await syncToStripe(id, parsed.value, 0);
    await saveDiscount(id, parsed.value, refs, null);
    return { ok: true, id, ...(warning ? { warning } : {}) };
  } catch (err) {
    return actionError(err);
  }
}

// Stripe coupons and promotion codes are immutable where it matters (code, amount, limits),
// so an edit replaces them.
export async function updateDiscountAction(id: unknown, input: unknown): Promise<DiscountActionResult> {
  await requirePermission("discounts");
  if (typeof id !== "string") return { ok: false, error: "Discount not found." };
  const parsed = normalizeDiscountInput(input);
  if (!parsed.ok) return parsed;
  try {
    const previous = await getDiscount(id);
    if (!previous) return { ok: false, error: "Discount not found." };
    if (await isDiscountCodeTaken(parsed.value.code, id)) {
      return { ok: false, error: "A discount with this code already exists." };
    }
    await unsyncFromStripe(previous);
    const { refs, warning } = await syncToStripe(id, parsed.value, previous.usageCount);
    await saveDiscount(id, parsed.value, refs, previous);
    return { ok: true, id, ...(warning ? { warning } : {}) };
  } catch (err) {
    return actionError(err);
  }
}

export async function deleteDiscountAction(id: unknown): Promise<ActionResult> {
  await requirePermission("discounts");
  if (typeof id !== "string") return { ok: false, error: "Discount not found." };
  try {
    const discount = await getDiscount(id);
    if (!discount) return { ok: true };
    await unsyncFromStripe(discount);
    await deleteDiscount(id);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the discount. Try again.");
  }
}
