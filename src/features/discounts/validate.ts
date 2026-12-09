import type { MinorUnits } from "@/lib/money";
import type {
  DiscountAppliesTo,
  DiscountCode,
  DiscountMinimumRequirement,
  DiscountStatus,
  DiscountValueType,
} from "@/features/discounts/types";

// Stripe promotion codes allow letters, digits and dashes only.
export const DISCOUNT_CODE_RE = /^[A-Za-z0-9-]{1,50}$/;

export type DiscountInput = Omit<
  DiscountCode,
  "id" | "usageCount" | "stripeCouponId" | "stripePromotionCodeId" | "createdAt" | "updatedAt"
>;

export function normalizeDiscountCode(code: string): string {
  return code.trim().toUpperCase();
}

export function discountStatus(d: Pick<DiscountCode, "startsAt" | "endsAt">, now = new Date()): DiscountStatus {
  if (d.endsAt && Date.parse(d.endsAt) <= now.getTime()) return "expired";
  if (Date.parse(d.startsAt) > now.getTime()) return "scheduled";
  return "active";
}

/** Codes whose every condition Stripe can enforce get a promotion code customers can type at Stripe. */
export function isStripeEnforceable(d: Pick<DiscountCode, "appliesTo" | "oncePerCustomer" | "minimumRequirement">): boolean {
  return d.appliesTo.type === "all" && !d.oncePerCustomer && d.minimumRequirement.type !== "quantity";
}

export interface DiscountLine {
  productId: string;
  collectionIds: string[];
  price: MinorUnits;
  quantity: number;
}

export interface DiscountContext {
  lines: DiscountLine[];
  now?: Date;
  /** Whether this customer already used the code; null when the customer is unknown (guest). */
  customerHasUsed: boolean | null;
}

export type DiscountEvaluation =
  | { ok: true; amount: MinorUnits; eligibleSubtotal: MinorUnits }
  | { ok: false; error: string };

export function isLineEligible(appliesTo: DiscountAppliesTo, line: Pick<DiscountLine, "productId" | "collectionIds">): boolean {
  switch (appliesTo.type) {
    case "all":
      return true;
    case "products":
      return appliesTo.productIds.includes(line.productId);
    case "collections":
      return line.collectionIds.some((id) => appliesTo.collectionIds.includes(id));
  }
}

export function discountAmount(valueType: DiscountValueType, value: number, eligibleSubtotal: MinorUnits): MinorUnits {
  const raw = valueType === "percentage" ? Math.round((eligibleSubtotal * value) / 100) : Math.round(value);
  return Math.max(0, Math.min(raw, eligibleSubtotal));
}

export function evaluateDiscount(d: DiscountCode, ctx: DiscountContext): DiscountEvaluation {
  const status = discountStatus(d, ctx.now);
  if (status === "expired") return { ok: false, error: "This discount code has expired." };
  if (status === "scheduled") return { ok: false, error: "This discount code isn't active yet." };
  if (d.usageLimit !== null && d.usageCount >= d.usageLimit) {
    return { ok: false, error: "This discount code has reached its usage limit." };
  }
  if (d.oncePerCustomer) {
    if (ctx.customerHasUsed === null) return { ok: false, error: "Sign in to use this discount code." };
    if (ctx.customerHasUsed) return { ok: false, error: "You've already used this discount code." };
  }
  const eligible = ctx.lines.filter((l) => isLineEligible(d.appliesTo, l));
  if (eligible.length === 0) {
    return { ok: false, error: "This discount code doesn't apply to the items in your cart." };
  }
  const eligibleSubtotal = eligible.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const eligibleQuantity = eligible.reduce((sum, l) => sum + l.quantity, 0);
  const min = d.minimumRequirement;
  if (min.type === "subtotal" && eligibleSubtotal < min.amount) {
    return { ok: false, error: "Your cart doesn't meet the minimum purchase for this discount code." };
  }
  if (min.type === "quantity" && eligibleQuantity < min.quantity) {
    return { ok: false, error: `Add at least ${min.quantity} eligible items to use this discount code.` };
  }
  return { ok: true, amount: discountAmount(d.valueType, d.value, eligibleSubtotal), eligibleSubtotal };
}

function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((v): v is string => typeof v === "string" && /^[\w-]{1,128}$/.test(v)))).slice(0, 250);
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function positiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Validates admin input for a discount code. */
export function normalizeDiscountInput(
  input: unknown,
): { ok: true; value: DiscountInput } | { ok: false; error: string } {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const code = typeof raw.code === "string" ? normalizeDiscountCode(raw.code) : "";
  if (!DISCOUNT_CODE_RE.test(code)) {
    return { ok: false, error: "Use 1-50 letters, numbers or dashes for the code." };
  }
  const valueType: DiscountValueType = raw.valueType === "fixed_amount" ? "fixed_amount" : "percentage";
  const value = Number(raw.value);
  if (valueType === "percentage" && !(value > 0 && value <= 100)) {
    return { ok: false, error: "Enter a percentage between 0 and 100." };
  }
  if (valueType === "fixed_amount" && !(Number.isInteger(value) && value > 0)) {
    return { ok: false, error: "Enter an amount greater than zero." };
  }

  const appliesRaw = (raw.appliesTo ?? {}) as Record<string, unknown>;
  const appliesType = appliesRaw.type === "products" || appliesRaw.type === "collections" ? appliesRaw.type : "all";
  const appliesTo: DiscountAppliesTo = {
    type: appliesType,
    productIds: appliesType === "products" ? idList(appliesRaw.productIds) : [],
    collectionIds: appliesType === "collections" ? idList(appliesRaw.collectionIds) : [],
  };
  if (appliesType === "products" && appliesTo.productIds.length === 0) {
    return { ok: false, error: "Select at least one product." };
  }
  if (appliesType === "collections" && appliesTo.collectionIds.length === 0) {
    return { ok: false, error: "Select at least one collection." };
  }

  const minRaw = (raw.minimumRequirement ?? {}) as Record<string, unknown>;
  let minimumRequirement: DiscountMinimumRequirement = { type: "none" };
  if (minRaw.type === "subtotal") {
    const amount = positiveInt(minRaw.amount);
    if (!amount) return { ok: false, error: "Enter a minimum purchase amount." };
    minimumRequirement = { type: "subtotal", amount };
  } else if (minRaw.type === "quantity") {
    const quantity = positiveInt(minRaw.quantity);
    if (!quantity) return { ok: false, error: "Enter a minimum quantity." };
    minimumRequirement = { type: "quantity", quantity };
  }

  const startsAt = isoOrNull(raw.startsAt) ?? new Date().toISOString();
  const endsAt = isoOrNull(raw.endsAt);
  if (endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return { ok: false, error: "The end date must be after the start date." };
  }
  const usageLimit = raw.usageLimit === null || raw.usageLimit === undefined || raw.usageLimit === "" ? null : positiveInt(raw.usageLimit);
  if (raw.usageLimit && usageLimit === null) return { ok: false, error: "Enter a usage limit of at least 1." };

  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 255) : code;
  return {
    ok: true,
    value: {
      code,
      title,
      valueType,
      value: valueType === "percentage" ? Math.round(value * 100) / 100 : value,
      appliesTo,
      minimumRequirement,
      usageLimit,
      oncePerCustomer: raw.oncePerCustomer === true,
      combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: false },
      startsAt,
      endsAt,
    },
  };
}
