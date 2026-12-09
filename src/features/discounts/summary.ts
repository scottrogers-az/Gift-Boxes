import { formatMoney } from "@/lib/money";
import type { DiscountCode } from "@/features/discounts/types";

type DiscountShape = Pick<DiscountCode, "valueType" | "value" | "appliesTo" | "minimumRequirement">;

export function discountValueText(d: Pick<DiscountCode, "valueType" | "value">, currencyCode: string): string {
  return d.valueType === "percentage" ? `${d.value}%` : formatMoney(d.value, currencyCode);
}

export function discountTargetText(d: Pick<DiscountCode, "appliesTo">): string {
  const { appliesTo } = d;
  if (appliesTo.type === "products") {
    const n = appliesTo.productIds.length;
    return `${n} product${n === 1 ? "" : "s"}`;
  }
  if (appliesTo.type === "collections") {
    const n = appliesTo.collectionIds.length;
    return `${n} collection${n === 1 ? "" : "s"}`;
  }
  return "entire order";
}

/** Shopify-style one-liner, e.g. "10% off entire order · Minimum purchase of $50.00". */
export function discountSummary(d: DiscountShape, currencyCode: string): string {
  const parts = [`${discountValueText(d, currencyCode)} off ${discountTargetText(d)}`];
  const min = d.minimumRequirement;
  if (min.type === "subtotal") parts.push(`Minimum purchase of ${formatMoney(min.amount, currencyCode)}`);
  if (min.type === "quantity") parts.push(`Minimum quantity of ${min.quantity} items`);
  return parts.join(" · ");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomDiscountCode(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}
