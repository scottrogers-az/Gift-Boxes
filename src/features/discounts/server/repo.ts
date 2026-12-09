import "server-only";

import { FieldValue, type DocumentSnapshot, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { customerIdForEmail } from "@/features/customers/server/repo";
import { normalizeDiscountCode, type DiscountInput } from "@/features/discounts/validate";
import type { DiscountCode } from "@/features/discounts/types";

export const DISCOUNTS = "discounts";
const DISCOUNT_USAGES = "discountUsages";

/** Stored alongside the DiscountCode fields. */
interface DiscountStorage {
  /** Upper-cased code for case-insensitive lookups. */
  codeKey: string;
  /** The Stripe promotion code was created inactive and waits for `startsAt`. */
  stripePromotionPending: boolean;
}

export function discountsCol() {
  return getAdminDb().collection(DISCOUNTS);
}

export function newDiscountId(): string {
  return discountsCol().doc().id;
}

export function discountFromDoc(snap: DocumentSnapshot): DiscountCode | null {
  const d = snap.data();
  if (!d || typeof d.code !== "string") return null;
  return {
    id: snap.id,
    code: d.code,
    title: d.title ?? d.code,
    valueType: d.valueType === "fixed_amount" ? "fixed_amount" : "percentage",
    value: Number(d.value) || 0,
    appliesTo: d.appliesTo ?? { type: "all", productIds: [], collectionIds: [] },
    minimumRequirement: d.minimumRequirement ?? { type: "none" },
    usageLimit: typeof d.usageLimit === "number" ? d.usageLimit : null,
    oncePerCustomer: d.oncePerCustomer === true,
    usageCount: Number(d.usageCount) || 0,
    combinesWith: d.combinesWith ?? { orderDiscounts: false, productDiscounts: false, shippingDiscounts: false },
    startsAt: d.startsAt,
    endsAt: d.endsAt ?? null,
    stripeCouponId: d.stripeCouponId ?? null,
    stripePromotionCodeId: d.stripePromotionCodeId ?? null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function getDiscount(id: string): Promise<DiscountCode | null> {
  if (!/^[\w-]{1,128}$/.test(id)) return null;
  return discountFromDoc(await discountsCol().doc(id).get());
}

export async function getDiscountByCode(code: string): Promise<DiscountCode | null> {
  const snap = await discountsCol().where("codeKey", "==", normalizeDiscountCode(code)).limit(1).get();
  return snap.empty ? null : discountFromDoc(snap.docs[0]);
}

export async function getDiscountByPromotionCodeId(promotionCodeId: string): Promise<DiscountCode | null> {
  const snap = await discountsCol().where("stripePromotionCodeId", "==", promotionCodeId).limit(1).get();
  return snap.empty ? null : discountFromDoc(snap.docs[0]);
}

export async function listDiscounts(): Promise<DiscountCode[]> {
  const snap = await discountsCol().orderBy("createdAt", "desc").get();
  return snap.docs.map(discountFromDoc).filter((d): d is DiscountCode => d !== null);
}

export async function isDiscountCodeTaken(code: string, exceptId?: string): Promise<boolean> {
  const snap = await discountsCol().where("codeKey", "==", normalizeDiscountCode(code)).limit(2).get();
  return snap.docs.some((d) => d.id !== exceptId);
}

export interface StripeDiscountRefs {
  stripeCouponId: string | null;
  stripePromotionCodeId: string | null;
  stripePromotionPending: boolean;
}

export async function saveDiscount(
  id: string,
  input: DiscountInput,
  stripe: StripeDiscountRefs,
  previous: DiscountCode | null,
): Promise<DiscountCode> {
  const now = new Date().toISOString();
  const data: Omit<DiscountCode, "id"> & DiscountStorage = {
    ...input,
    usageCount: previous?.usageCount ?? 0,
    stripeCouponId: stripe.stripeCouponId,
    stripePromotionCodeId: stripe.stripePromotionCodeId,
    stripePromotionPending: stripe.stripePromotionPending,
    codeKey: normalizeDiscountCode(input.code),
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
  await discountsCol().doc(id).set(data);
  return { id, ...input, usageCount: data.usageCount, stripeCouponId: data.stripeCouponId, stripePromotionCodeId: data.stripePromotionCodeId, createdAt: data.createdAt, updatedAt: now };
}

export async function deleteDiscount(id: string): Promise<void> {
  await discountsCol().doc(id).delete();
}

export async function listPendingPromotionDiscounts(): Promise<DiscountCode[]> {
  const snap = await discountsCol().where("stripePromotionPending", "==", true).limit(20).get();
  return snap.docs.map(discountFromDoc).filter((d): d is DiscountCode => d !== null);
}

export async function clearPromotionPending(id: string): Promise<void> {
  await discountsCol().doc(id).update({ stripePromotionPending: false });
}

function usageRef(discountId: string, email: string) {
  return getAdminDb().collection(DISCOUNT_USAGES).doc(`${discountId}_${customerIdForEmail(email)}`);
}

export async function hasCustomerUsedDiscount(discountId: string, email: string): Promise<boolean> {
  return (await usageRef(discountId, email).get()).exists;
}

/** Undoes recordDiscountUsageInTransaction for an order whose payment failed. Reads then writes. */
export async function reverseDiscountUsageInTransaction(
  tx: Transaction,
  discountId: string,
  email: string | null,
  orderId: string,
): Promise<void> {
  const ref = discountsCol().doc(discountId);
  const usage = email ? usageRef(discountId, email) : null;
  const [discountSnap, usageSnap] = await Promise.all([tx.get(ref), usage ? tx.get(usage) : null]);
  const discount = discountFromDoc(discountSnap);
  if (discount && discount.usageCount > 0) tx.update(ref, { usageCount: FieldValue.increment(-1) });
  if (usage && usageSnap?.get("orderId") === orderId) tx.delete(usage);
}

/** Reads then writes, so the caller must do its own reads first. Null when the code was deleted. */
export async function recordDiscountUsageInTransaction(
  tx: Transaction,
  discountId: string,
  email: string | null,
  orderId: string,
): Promise<DiscountCode | null> {
  const ref = discountsCol().doc(discountId);
  const discount = discountFromDoc(await tx.get(ref));
  if (!discount) return null;
  tx.update(ref, { usageCount: FieldValue.increment(1) });
  if (email) tx.set(usageRef(discountId, email), { discountId, orderId, createdAt: new Date().toISOString() });
  return { ...discount, usageCount: discount.usageCount + 1 };
}
