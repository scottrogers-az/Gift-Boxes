import type { MinorUnits } from "@/lib/money";
import type { Product } from "@/features/products/types";
import { variantImage } from "@/features/products/variants";

export const MAX_CHECKOUT_LINES = 50;
export const MAX_LINE_QUANTITY = 999;

export interface CheckoutLineInput {
  productId: string;
  variantId: string;
  quantity: number;
}

/** A cart line priced and described from Firestore, never from the client. */
export interface CheckoutLine {
  productId: string;
  variantId: string;
  handle: string;
  title: string;
  variantTitle: string | null;
  sku: string | null;
  quantity: number;
  price: MinorUnits;
  imageSrc: string | null;
  requiresShipping: boolean;
  collectionIds: string[];
  /** Set when a quantity break lowered `price`: the variant's own price. */
  compareAtPrice?: MinorUnits;
  quantityBreakPercent?: number;
}

export type LineIssueReason = "unavailable" | "out_of_stock" | "insufficient_stock";

export interface LineIssue {
  productId: string;
  variantId: string;
  title: string;
  reason: LineIssueReason;
  /** Units that can still be bought, for insufficient_stock. */
  available: number | null;
}

const ID = /^[\w-]{1,128}$/;

/** Parses untrusted cart lines, merging duplicates. Null when the input is unusable. */
export function parseCheckoutLines(input: unknown): CheckoutLineInput[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_CHECKOUT_LINES) return null;
  const merged = new Map<string, CheckoutLineInput>();
  for (const raw of input) {
    const line = raw as Partial<CheckoutLineInput> | null;
    const { productId, variantId, quantity } = line ?? {};
    if (typeof productId !== "string" || !ID.test(productId)) return null;
    if (typeof variantId !== "string" || !ID.test(variantId)) return null;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) return null;
    const key = `${productId}::${variantId}`;
    const existing = merged.get(key);
    merged.set(key, {
      productId,
      variantId,
      quantity: Math.min(MAX_LINE_QUANTITY, (existing?.quantity ?? 0) + quantity),
    });
  }
  return [...merged.values()];
}

export function validateCheckoutLines(
  inputs: CheckoutLineInput[],
  products: Product[],
): { lines: CheckoutLine[]; issues: LineIssue[] } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: CheckoutLine[] = [];
  const issues: LineIssue[] = [];
  for (const input of inputs) {
    const product = byId.get(input.productId);
    const variant = product?.variants.find((v) => v.id === input.variantId);
    if (!product || product.status !== "active" || !variant) {
      issues.push({ ...ids(input), title: product?.title ?? "An item", reason: "unavailable", available: null });
      continue;
    }
    const title = variant.optionValues.length ? `${product.title} (${variant.title})` : product.title;
    if (variant.tracked && variant.inventoryPolicy === "deny" && input.quantity > variant.inventoryQuantity) {
      const available = Math.max(0, variant.inventoryQuantity);
      issues.push({
        ...ids(input),
        title,
        reason: available === 0 ? "out_of_stock" : "insufficient_stock",
        available,
      });
      continue;
    }
    lines.push({
      productId: product.id,
      variantId: variant.id,
      handle: product.handle,
      title: product.title,
      variantTitle: variant.optionValues.length ? variant.title : null,
      sku: variant.sku,
      quantity: input.quantity,
      price: variant.price,
      imageSrc: variantImage(product, variant)?.src ?? null,
      requiresShipping: variant.requiresShipping,
      collectionIds: product.collectionIds,
    });
  }
  return { lines, issues };
}

function ids(input: CheckoutLineInput) {
  return { productId: input.productId, variantId: input.variantId };
}

export function linesSubtotal(lines: Pick<CheckoutLine, "price" | "quantity">[]): MinorUnits {
  return lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
}

export function describeLineIssue(issue: LineIssue): string {
  switch (issue.reason) {
    case "unavailable":
      return `${issue.title} is no longer available.`;
    case "out_of_stock":
      return `${issue.title} is out of stock.`;
    case "insufficient_stock":
      return `Only ${issue.available} of ${issue.title} left in stock.`;
  }
}
