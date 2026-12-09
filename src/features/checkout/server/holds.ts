import "server-only";

import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { productFromDoc, productsCol } from "@/features/products/server/repo";
import { discountFromDoc, discountsCol } from "@/features/discounts/server/repo";
import { customerIdForEmail } from "@/features/customers/server/repo";
import type { DiscountCode } from "@/features/discounts/types";
import type { CheckoutLine } from "@/features/checkout/lines";

/**
 * Stock and limited discount codes are held from the moment a shopper opens Stripe Checkout until
 * the order is created or the hold expires, so two checkouts can't both take the last unit or the
 * last redemption. Holds live beside the product/discount (one doc per id) so editor saves can't wipe them.
 */
const STOCK_HOLDS = "stockHolds";
const DISCOUNT_HOLDS = "discountHolds";

/** Over Stripe Checkout's 30-minute minimum with room for clock skew; holds outlive it a little so a last-second payment still counts. */
export const CHECKOUT_SESSION_MS = 34 * 60 * 1000;
const HOLD_MS = CHECKOUT_SESSION_MS + 5 * 60 * 1000;

interface StockHold {
  lines: Record<string, number>;
  expiresAt: number;
}

interface DiscountHold {
  customer: string | null;
  expiresAt: number;
}

export interface HoldIssue {
  productId: string;
  variantId: string;
  available: number;
}

export class DiscountHoldError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiscountHoldError";
  }
}

function expiredDeletes(holds: Record<string, { expiresAt: number }> | undefined, now: number) {
  return Object.fromEntries(
    Object.entries(holds ?? {})
      .filter(([, h]) => !(h?.expiresAt > now))
      .map(([id]) => [id, FieldValue.delete()]),
  );
}

function live<T extends { expiresAt: number }>(holds: Record<string, T> | undefined, now: number, except: string) {
  return Object.entries(holds ?? {}).filter(([id, h]) => id !== except && h.expiresAt > now);
}

/**
 * Takes the holds for a new checkout. Returns the lines that no longer fit once other open
 * checkouts are counted, or throws DiscountHoldError when the code has no redemptions left.
 * Nothing is held unless everything fits.
 */
export async function holdCheckout(
  checkoutId: string,
  lines: CheckoutLine[],
  discount: DiscountCode | null,
  email: string | null,
): Promise<HoldIssue[]> {
  const productIds = Array.from(new Set(lines.map((l) => l.productId)));
  const limitedDiscount = discount && (discount.usageLimit !== null || discount.oncePerCustomer) ? discount : null;

  return getAdminDb().runTransaction(async (tx) => {
    const now = Date.now();
    const productRefs = productIds.map((id) => productsCol().doc(id));
    const holdRefs = productIds.map((id) => getAdminDb().collection(STOCK_HOLDS).doc(id));
    const discountRef = limitedDiscount ? discountsCol().doc(limitedDiscount.id) : null;
    const discountHoldRef = limitedDiscount ? getAdminDb().collection(DISCOUNT_HOLDS).doc(limitedDiscount.id) : null;
    const snaps = await tx.getAll(...productRefs, ...holdRefs, ...(discountRef && discountHoldRef ? [discountRef, discountHoldRef] : []));
    const products = snaps.slice(0, productIds.length);
    const holdDocs = snaps.slice(productIds.length, productIds.length * 2);

    const issues: HoldIssue[] = [];
    const writes: [FirebaseFirestore.DocumentReference, StockHold][] = [];
    productIds.forEach((productId, i) => {
      const product = productFromDoc(products[i]);
      if (!product) return;
      const others = live(holdDocs[i].get("holds") as Record<string, StockHold> | undefined, now, checkoutId);
      const mine: Record<string, number> = {};
      for (const line of lines.filter((l) => l.productId === productId)) {
        const variant = product.variants.find((v) => v.id === line.variantId);
        if (!variant || !variant.tracked || variant.inventoryPolicy !== "deny") continue;
        const held = others.reduce((sum, [, h]) => sum + (h.lines[line.variantId] ?? 0), 0);
        const available = Math.max(0, variant.inventoryQuantity - held);
        if (line.quantity > available) issues.push({ productId, variantId: line.variantId, available });
        mine[line.variantId] = (mine[line.variantId] ?? 0) + line.quantity;
      }
      if (Object.keys(mine).length > 0) writes.push([holdRefs[i], { lines: mine, expiresAt: now + HOLD_MS }]);
    });

    let discountWrite: DiscountHold | null = null;
    if (limitedDiscount && discountHoldRef) {
      const current = discountFromDoc(snaps[productIds.length * 2]) ?? limitedDiscount;
      const others = live(snaps[productIds.length * 2 + 1].get("holds") as Record<string, DiscountHold> | undefined, now, checkoutId);
      const customer = email ? customerIdForEmail(email) : null;
      if (current.usageLimit !== null && current.usageCount + others.length >= current.usageLimit) {
        throw new DiscountHoldError(
          others.length > 0
            ? "This discount code's last uses are being redeemed in other checkouts. Try again in a few minutes."
            : "This discount code has reached its usage limit.",
        );
      }
      if (current.oncePerCustomer && customer && others.some(([, h]) => h.customer === customer)) {
        throw new DiscountHoldError("You're already using this discount code in another checkout.");
      }
      discountWrite = { customer, expiresAt: now + HOLD_MS };
    }

    if (issues.length > 0) return issues;
    // Abandoned checkouts never release their holds, so each write also clears the expired ones.
    const holdsFor = (i: number) => holdDocs[i].get("holds") as Record<string, StockHold> | undefined;
    productIds.forEach((_, i) => {
      const mine = writes.find(([ref]) => ref === holdRefs[i])?.[1];
      const expired = expiredDeletes(holdsFor(i), now);
      if (mine || Object.keys(expired).length > 0) {
        tx.set(holdRefs[i], { holds: { ...expired, ...(mine ? { [checkoutId]: mine } : {}) } }, { merge: true });
      }
    });
    if (discountWrite && discountHoldRef) {
      const existing = snaps[productIds.length * 2 + 1].get("holds") as Record<string, DiscountHold> | undefined;
      tx.set(discountHoldRef, { holds: { ...expiredDeletes(existing, now), [checkoutId]: discountWrite } }, { merge: true });
    }
    return [];
  });
}

/** Drops a checkout's stock holds inside the transaction that turns them into a sale (or abandons them). */
export function releaseStockHoldsInTransaction(tx: Transaction, checkoutId: string, productIds: string[]): void {
  for (const id of new Set(productIds)) {
    tx.set(getAdminDb().collection(STOCK_HOLDS).doc(id), { holds: { [checkoutId]: FieldValue.delete() } }, { merge: true });
  }
}

export function releaseDiscountHoldInTransaction(tx: Transaction, checkoutId: string, discountId: string): void {
  tx.set(getAdminDb().collection(DISCOUNT_HOLDS).doc(discountId), { holds: { [checkoutId]: FieldValue.delete() } }, { merge: true });
}

/** Best-effort release when Stripe Checkout couldn't be opened; holds expire on their own anyway. */
export async function releaseCheckoutHolds(checkoutId: string, productIds: string[], discountId: string | null): Promise<void> {
  try {
    await getAdminDb().runTransaction(async (tx) => {
      releaseStockHoldsInTransaction(tx, checkoutId, productIds);
      if (discountId) releaseDiscountHoldInTransaction(tx, checkoutId, discountId);
    });
  } catch (err) {
    console.warn("Releasing checkout holds failed", err);
  }
}
