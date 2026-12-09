import type { MinorUnits } from "@/lib/money";

export const MAX_TIERS = 4;

export interface QuantityBreakTier {
  /** Units of the same product (any variants) needed for this tier. */
  minQuantity: number;
  percentOff: number;
  /** Optional badge text on the product page, e.g. "Most popular". */
  label: string;
}

export type QuantityBreakScope = "all" | "products" | "collections";

export interface QuantityBreakSettings {
  enabled: boolean;
  tiers: QuantityBreakTier[];
  scope: QuantityBreakScope;
  productIds: string[];
  collectionIds: string[];
  /** Off: a discount code can't be used on a cart that has quantity break savings. */
  combinesWithDiscountCodes: boolean;
}

export const QUANTITY_BREAK_DEFAULTS: QuantityBreakSettings = {
  enabled: false,
  tiers: [
    { minQuantity: 2, percentOff: 10, label: "" },
    { minQuantity: 3, percentOff: 15, label: "Most popular" },
  ],
  scope: "all",
  productIds: [],
  collectionIds: [],
  combinesWithDiscountCodes: false,
};

function ids(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (v): v is string => typeof v === "string" && /^[\w-]{1,128}$/.test(v)
      )
    ),
  ].slice(0, 250);
}

/** Tiers sorted by quantity, one per quantity, 2+ units and 1–90% off. */
export function normalizeTiers(value: unknown): QuantityBreakTier[] {
  if (!Array.isArray(value)) return [];
  const byQuantity = new Map<number, QuantityBreakTier>();
  for (const raw of value) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const minQuantity = Math.round(Number(r.minQuantity));
    const percentOff = Math.round(Number(r.percentOff) * 10) / 10;
    if (!Number.isFinite(minQuantity) || minQuantity < 2 || minQuantity > 999)
      continue;
    if (!Number.isFinite(percentOff) || percentOff <= 0 || percentOff > 90)
      continue;
    byQuantity.set(minQuantity, {
      minQuantity,
      percentOff,
      label: typeof r.label === "string" ? r.label.trim().slice(0, 30) : "",
    });
  }
  // Buying more must never be a worse deal, so each tier has to beat the one before.
  const rising: QuantityBreakTier[] = [];
  for (const t of [...byQuantity.values()].sort(
    (a, b) => a.minQuantity - b.minQuantity
  )) {
    if (
      rising.length === 0 ||
      t.percentOff > rising[rising.length - 1].percentOff
    )
      rising.push(t);
  }
  return rising.slice(0, MAX_TIERS);
}

/** Why admin input can't be saved as-is, or null (so the form never shows tiers the server dropped). */
export function tierProblem(value: unknown): string | null {
  if (!Array.isArray(value)) return "Add at least one tier.";
  if (value.length > MAX_TIERS) return `Use at most ${MAX_TIERS} tiers.`;
  const seen = new Set<number>();
  let lastQuantity = 0;
  let lastPercent = 0;
  for (const raw of value) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const q = Number(r.minQuantity);
    const p = Number(r.percentOff);
    if (!Number.isInteger(q) || q < 2 || q > 999)
      return "Each tier needs a whole quantity from 2 to 999.";
    if (!Number.isFinite(p) || p <= 0 || p > 90)
      return "Each tier's discount must be more than 0% and at most 90%.";
    if (seen.has(q)) return `There are two tiers for ${q} items.`;
    if (q < lastQuantity)
      return "List tiers from the smallest quantity to the largest.";
    if (p <= lastPercent)
      return "Each tier must give a bigger discount than the one before it.";
    seen.add(q);
    lastQuantity = q;
    lastPercent = p;
  }
  return null;
}

export function normalizeQuantityBreakSettings(
  raw: unknown
): QuantityBreakSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const scope =
    r.scope === "products" || r.scope === "collections" ? r.scope : "all";
  return {
    enabled: r.enabled === true,
    tiers:
      r.tiers === undefined
        ? QUANTITY_BREAK_DEFAULTS.tiers
        : normalizeTiers(r.tiers),
    scope,
    productIds: ids(r.productIds),
    collectionIds: ids(r.collectionIds),
    combinesWithDiscountCodes: r.combinesWithDiscountCodes === true,
  };
}

/** Whether a product gets quantity breaks at all. */
export function qualifiesForBreaks(
  settings: QuantityBreakSettings,
  product: { id: string; collectionIds: string[] }
): boolean {
  if (!settings.enabled || settings.tiers.length === 0) return false;
  if (settings.scope === "products")
    return settings.productIds.includes(product.id);
  if (settings.scope === "collections")
    return product.collectionIds.some((c) =>
      settings.collectionIds.includes(c)
    );
  return true;
}

/** The best tier reached by `quantity` units, or null. */
export function tierForQuantity(
  tiers: QuantityBreakTier[],
  quantity: number
): QuantityBreakTier | null {
  let best: QuantityBreakTier | null = null;
  for (const t of tiers) if (quantity >= t.minQuantity) best = t;
  return best;
}

/** Unit price after a percentage off, rounded to the minor unit. */
export function breakUnitPrice(
  price: MinorUnits,
  percentOff: number
): MinorUnits {
  return Math.round((price * (100 - percentOff)) / 100);
}

export interface BreakableLine {
  productId: string;
  quantity: number;
  price: MinorUnits;
  collectionIds: string[];
}

export type WithBreak<T> = T & {
  compareAtPrice?: MinorUnits;
  quantityBreakPercent?: number;
};

/**
 * Applies the reached tier to each line's unit price. Units are counted per product across its
 * variants, so 1 red + 1 blue of the same product reaches a "buy 2" tier.
 */
export function applyQuantityBreaks<T extends BreakableLine>(
  lines: T[],
  settings: QuantityBreakSettings
): WithBreak<T>[] {
  if (!settings.enabled || settings.tiers.length === 0) return lines;
  const units = new Map<string, number>();
  for (const l of lines)
    units.set(l.productId, (units.get(l.productId) ?? 0) + l.quantity);
  return lines.map((l) => {
    if (
      !qualifiesForBreaks(settings, {
        id: l.productId,
        collectionIds: l.collectionIds,
      })
    )
      return l;
    const tier = tierForQuantity(settings.tiers, units.get(l.productId) ?? 0);
    if (!tier) return l;
    const price = breakUnitPrice(l.price, tier.percentOff);
    return price < l.price
      ? {
          ...l,
          price,
          compareAtPrice: l.price,
          quantityBreakPercent: tier.percentOff,
        }
      : l;
  });
}
