import { newId } from "./handle";
import type {
  Product,
  ProductOption,
  ProductVariant,
} from "./types";

export const DEFAULT_VARIANT_TITLE = "Default Title";

export function variantTitle(optionValues: string[]): string {
  return optionValues.length ? optionValues.join(" / ") : DEFAULT_VARIANT_TITLE;
}

export function blankVariant(
  optionValues: string[] = [],
  template?: Partial<ProductVariant>,
): ProductVariant {
  return {
    price: 0,
    compareAtPrice: null,
    sku: null,
    barcode: null,
    inventoryQuantity: 0,
    inventoryPolicy: "deny",
    tracked: true,
    weight: null,
    weightUnit: "kg",
    requiresShipping: true,
    imageId: null,
    ...template,
    id: newId(),
    optionValues,
    title: variantTitle(optionValues),
  };
}

function cartesian(options: ProductOption[]): string[][] {
  return options.reduce<string[][]>(
    (combos, option) =>
      combos.flatMap((combo) => option.values.map((value) => [...combo, value])),
    [[]],
  );
}

export const variantKey = (values: string[]) => values.join("\u0000");

/**
 * Rebuilds the variant list for a set of options, keeping the data of variants whose
 * option values still exist. New combinations copy price/shipping from the first variant.
 */
export function generateVariants(
  options: ProductOption[],
  existing: ProductVariant[],
): ProductVariant[] {
  const usable = options.filter((o) => o.name.trim() && o.values.length > 0);
  const template = existing[0];
  const templateFields: Partial<ProductVariant> = template
    ? {
        price: template.price,
        compareAtPrice: template.compareAtPrice,
        tracked: template.tracked,
        inventoryPolicy: template.inventoryPolicy,
        weight: template.weight,
        weightUnit: template.weightUnit,
        requiresShipping: template.requiresShipping,
      }
    : {};

  if (usable.length === 0) {
    const keep = existing.find((v) => v.optionValues.length === 0) ?? template;
    return [
      keep
        ? { ...keep, optionValues: [], title: DEFAULT_VARIANT_TITLE }
        : blankVariant([], templateFields),
    ];
  }

  const byKey = new Map(existing.map((v) => [variantKey(v.optionValues), v]));
  return cartesian(usable).map((values) => {
    const match = byKey.get(variantKey(values));
    return match
      ? { ...match, title: variantTitle(values) }
      : blankVariant(values, templateFields);
  });
}

export function isVariantAvailable(variant: ProductVariant): boolean {
  return (
    !variant.tracked ||
    variant.inventoryPolicy === "continue" ||
    variant.inventoryQuantity > 0
  );
}

export function isProductAvailable(product: Pick<Product, "variants">): boolean {
  return product.variants.some(isVariantAvailable);
}

export function priceRange(product: Pick<Product, "variants">) {
  const prices = product.variants.map((v) => v.price);
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const cheapest = product.variants.find((v) => v.price === min);
  return { min, max, compareAt: cheapest?.compareAtPrice ?? null };
}

export function totalInventory(product: Pick<Product, "variants">): number {
  return product.variants
    .filter((v) => v.tracked)
    .reduce((sum, v) => sum + v.inventoryQuantity, 0);
}

export function hasOnlyDefaultVariant(product: Pick<Product, "options" | "variants">) {
  return product.options.length === 0 && product.variants.length <= 1;
}

export function featuredImage(product: Pick<Product, "media">) {
  return product.media[0] ?? null;
}

export function variantImage(
  product: Pick<Product, "media">,
  variant: ProductVariant | null | undefined,
) {
  return (
    (variant?.imageId && product.media.find((m) => m.id === variant.imageId)) ||
    featuredImage(product)
  );
}
