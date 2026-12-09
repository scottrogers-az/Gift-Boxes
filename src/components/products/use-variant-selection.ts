"use client";

import { useMemo, useState } from "react";
import type { CartItemInput } from "@/context/cart-context";
import { isVariantAvailable, variantImage } from "@/features/products/variants";
import type { Product, ProductVariant } from "@/features/products/types";

function initialValues(product: Product): string[] {
  const start = product.variants.find(isVariantAvailable) ?? product.variants[0];
  return start ? [...start.optionValues] : [];
}

export function useVariantSelection(product: Product) {
  const [values, setValues] = useState<string[]>(() => initialValues(product));

  const selected = useMemo(
    () =>
      product.variants.find(
        (v) =>
          v.optionValues.length === values.length &&
          v.optionValues.every((value, i) => value === values[i]),
      ) ?? null,
    [product.variants, values],
  );

  function selectOption(index: number, value: string) {
    setValues((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }

  /** Whether choosing `value` for option `index` (keeping the other choices) is buyable. */
  function isValueAvailable(index: number, value: string): boolean {
    return product.variants.some(
      (v) =>
        v.optionValues[index] === value &&
        v.optionValues.every((ov, i) => i === index || ov === values[i]) &&
        isVariantAvailable(v),
    );
  }

  return {
    values,
    selected,
    selectOption,
    isValueAvailable,
    available: selected ? isVariantAvailable(selected) : false,
    image: variantImage(product, selected),
  };
}

export function cartLine(product: Product, variant: ProductVariant): CartItemInput {
  return {
    productId: product.id,
    variantId: variant.id,
    handle: product.handle,
    title: product.title,
    variantTitle: variant.optionValues.length ? variant.title : null,
    price: variant.price,
    image: variantImage(product, variant)?.src ?? null,
  };
}
