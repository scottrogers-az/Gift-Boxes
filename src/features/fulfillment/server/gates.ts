import "server-only";

import { getFulfillmentModel } from "@/features/fulfillment/server/settings";
import { FULFILLMENT_MODEL_INFO, type FulfillmentModel } from "@/features/fulfillment/types";
import type { ProductInput, ProductVariant } from "@/features/products/types";

type GateResult = { ok: true } | { ok: false; error: string };

export function supplierName(model: FulfillmentModel): string {
  return FULFILLMENT_MODEL_INFO[model].supplier ?? "your supplier";
}

export function ownOnlyError(model: FulfillmentModel): string {
  return `This store's products come from ${supplierName(model)}. Import them from Products instead.`;
}

/** For actions that only make sense when the store holds its own stock. */
export async function requireOwnInventory(): Promise<GateResult> {
  const model = await getFulfillmentModel();
  if (model === "own") return { ok: true };
  return { ok: false, error: ownOnlyError(model) };
}

type FitVariant = Pick<ProductVariant, "supplier" | "tracked" | "inventoryPolicy" | "inventoryQuantity">;

/** A combination the supplier doesn't offer: kept as an unsellable placeholder because options generate every combination. */
export function isUnofferedCombination(v: FitVariant): boolean {
  return !v.supplier && v.tracked && v.inventoryPolicy === "deny" && v.inventoryQuantity <= 0;
}

/** Whether a product can be sold under `model`: own products have no supplier links; supplier products link to it. */
export function fitsModel(variants: FitVariant[], model: FulfillmentModel): boolean {
  if (model === "own") return variants.every((v) => !v.supplier);
  return (
    variants.some((v) => v.supplier?.provider === model) &&
    variants.every((v) => v.supplier?.provider === model || isUnofferedCombination(v))
  );
}

export function misfitError(model: FulfillmentModel): string {
  return model === "own"
    ? "This product was imported from a supplier, and the store now uses its own inventory. Keep it archived or delete it."
    : `This product isn't from ${supplierName(model)}, so this store can't sell it. Keep it archived or delete it.`;
}

/**
 * Edits allowed on a supplier product: everything except its options, variants, SKUs and stock,
 * which mirror the supplier. Returns the input with those fields restored from `stored`.
 */
export function lockSupplierFields(
  input: ProductInput,
  stored: ProductInput,
  model: FulfillmentModel,
): { ok: true; value: ProductInput } | { ok: false; error: string } {
  const sameOptions =
    JSON.stringify(input.options.map((o) => [o.name, o.values])) ===
    JSON.stringify(stored.options.map((o) => [o.name, o.values]));
  const storedById = new Map(stored.variants.map((v) => [v.id, v]));
  // One-to-one: a repeated id would let one supplier variant stand in for two option combinations.
  const sameVariants =
    input.variants.length === stored.variants.length &&
    new Set(input.variants.map((v) => v.id)).size === stored.variants.length &&
    input.variants.every((v) => storedById.has(v.id));
  if (!sameOptions || !sameVariants) {
    return {
      ok: false,
      error: `Options and variants come from ${supplierName(model)} and can't be changed here.`,
    };
  }
  return {
    ok: true,
    value: {
      ...input,
      variants: input.variants.map((v) => {
        const s = storedById.get(v.id)!;
        // Option values pin which supplier variant ships, so they can't move between variant ids.
        return {
          ...v,
          optionValues: s.optionValues,
          title: s.title,
          sku: s.sku,
          inventoryQuantity: s.inventoryQuantity,
          inventoryPolicy: s.inventoryPolicy,
          tracked: s.tracked,
          weight: s.weight,
          weightUnit: s.weightUnit,
          requiresShipping: s.requiresShipping,
          supplier: s.supplier,
        };
      }),
    },
  };
}

/** Staff input never sets supplier links; `saveProduct` keeps the stored ones. */
export function withoutSupplierLinks(input: ProductInput): ProductInput {
  return {
    ...input,
    variants: input.variants.map((v) => {
      const copy = { ...v };
      delete copy.supplier;
      return copy;
    }),
  };
}
