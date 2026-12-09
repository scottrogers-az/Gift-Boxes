import "server-only";

import type Stripe from "stripe";
import type { MinorUnits } from "@/lib/money";
import type { DiscountCode } from "@/features/discounts/types";
import { discountStatus, isStripeEnforceable } from "@/features/discounts/validate";
import {
  clearPromotionPending,
  listPendingPromotionDiscounts,
  type StripeDiscountRefs,
} from "@/features/discounts/server/repo";

// Discount codes reach Stripe two ways:
// 1. Codes Stripe can fully enforce (whole order, no once-per-customer, no minimum quantity)
//    get a coupon + promotion code, so customers can also type them in Stripe's promo box.
// 2. Every code applied through the store's own checkout is validated on the server
//    (dates, limits, minimums, product/collection scope) and sent as a one-off coupon for
//    exactly that session. Stripe can't scope coupons to ad-hoc `price_data` line items, so
//    scoped codes only work this way.

const NO_REFS: StripeDiscountRefs = { stripeCouponId: null, stripePromotionCodeId: null, stripePromotionPending: false };
const toUnix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

export async function syncDiscountToStripe(
  stripe: Stripe,
  discount: Omit<DiscountCode, "stripeCouponId" | "stripePromotionCodeId">,
  currencyCode: string,
): Promise<StripeDiscountRefs> {
  const status = discountStatus(discount);
  if (!isStripeEnforceable(discount) || status === "expired") return NO_REFS;
  const remaining = discount.usageLimit === null ? null : discount.usageLimit - discount.usageCount;
  if (remaining !== null && remaining <= 0) return NO_REFS;

  const currency = currencyCode.toLowerCase();
  const coupon = await stripe.coupons.create({
    ...(discount.valueType === "percentage"
      ? { percent_off: discount.value }
      : { amount_off: discount.value, currency }),
    duration: "once",
    name: discount.title.slice(0, 40),
    metadata: { discountId: discount.id },
  });
  const min = discount.minimumRequirement;
  const pending = status === "scheduled";
  const promotion = await stripe.promotionCodes.create({
    promotion: { type: "coupon", coupon: coupon.id },
    code: discount.code,
    active: !pending,
    ...(remaining !== null ? { max_redemptions: remaining } : {}),
    ...(discount.endsAt ? { expires_at: toUnix(discount.endsAt) } : {}),
    ...(min.type === "subtotal"
      ? { restrictions: { minimum_amount: min.amount, minimum_amount_currency: currency } }
      : {}),
    metadata: { discountId: discount.id },
  });
  return { stripeCouponId: coupon.id, stripePromotionCodeId: promotion.id, stripePromotionPending: pending };
}

export async function removeDiscountFromStripe(
  stripe: Stripe,
  refs: Pick<DiscountCode, "stripeCouponId" | "stripePromotionCodeId">,
): Promise<void> {
  if (refs.stripePromotionCodeId) {
    await stripe.promotionCodes.update(refs.stripePromotionCodeId, { active: false }).catch((err) => {
      console.warn("Couldn't deactivate the Stripe promotion code", err);
    });
  }
  if (refs.stripeCouponId) {
    await stripe.coupons.del(refs.stripeCouponId).catch((err) => {
      console.warn("Couldn't delete the Stripe coupon", err);
    });
  }
}

/** Stripe has no start date for promotion codes, so scheduled ones are switched on lazily. */
export async function activateDuePromotionCodes(stripe: Stripe): Promise<void> {
  const pending = await listPendingPromotionDiscounts();
  for (const d of pending) {
    if (discountStatus(d) === "scheduled" || !d.stripePromotionCodeId) continue;
    try {
      if (discountStatus(d) === "active") {
        await stripe.promotionCodes.update(d.stripePromotionCodeId, { active: true });
      }
      await clearPromotionPending(d.id);
    } catch (err) {
      console.warn(`Couldn't activate the promotion code for discount ${d.id}`, err);
    }
  }
}

export async function deactivatePromotionCode(stripe: Stripe, promotionCodeId: string): Promise<void> {
  await stripe.promotionCodes.update(promotionCodeId, { active: false }).catch((err) => {
    console.warn("Couldn't deactivate the Stripe promotion code", err);
  });
}

/** A single-use coupon carrying the server-computed discount for one checkout session. */
export async function createCheckoutCoupon(
  stripe: Stripe,
  {
    discount,
    amount,
    currencyCode,
    checkoutId,
  }: { discount: DiscountCode; amount: MinorUnits; currencyCode: string; checkoutId: string },
): Promise<string> {
  const wholeOrderPercent = discount.valueType === "percentage" && discount.appliesTo.type === "all";
  const coupon = await stripe.coupons.create(
    {
      ...(wholeOrderPercent
        ? { percent_off: discount.value }
        : { amount_off: amount, currency: currencyCode.toLowerCase() }),
      duration: "once",
      max_redemptions: 1,
      redeem_by: Math.floor(Date.now() / 1000) + 25 * 60 * 60,
      name: discount.code.slice(0, 40),
      metadata: { discountId: discount.id, checkoutId },
    },
    { idempotencyKey: `checkout-coupon-${checkoutId}` },
  );
  return coupon.id;
}
