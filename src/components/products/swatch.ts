import type { Product } from "@/features/products/types";

const SWATCH_COLORS: Record<string, string> = {
  sage: "#9AA894",
  sand: "#D9CBB4",
  charcoal: "#3A3B3C",
  white: "#F4F2EE",
  "off-white": "#F4F2EE",
  cream: "#EFE6D5",
  terracotta: "#C06A4C",
  black: "#1C1C1C",
  grey: "#9A9A9A",
  gray: "#9A9A9A",
  navy: "#1F2A44",
  blue: "#4A6FA5",
  green: "#4F7A55",
  olive: "#77784A",
  red: "#B5403A",
  pink: "#E3A6AE",
  yellow: "#E6C35C",
  orange: "#D9833B",
  brown: "#7A5A43",
  beige: "#D8C8AE",
};

export function swatchColor(value: string): string | null {
  const key = value.trim().toLowerCase();
  return Object.hasOwn(SWATCH_COLORS, key) ? SWATCH_COLORS[key] : null;
}

export function colorOptionIndex(product: Pick<Product, "options">): number {
  return product.options.findIndex((o) => /^colou?r$/i.test(o.name.trim()));
}

/** The first image of the variant that has this colour, if any. */
export function imageForColor(product: Product, index: number, value: string) {
  const variant = product.variants.find((v) => v.optionValues[index] === value && v.imageId);
  return variant ? (product.media.find((m) => m.id === variant.imageId) ?? null) : null;
}
