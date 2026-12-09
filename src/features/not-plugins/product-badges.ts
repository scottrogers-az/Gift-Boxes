import { isVariantAvailable, priceRange } from "@/features/products/variants";
import type { Product, ProductVariant } from "@/features/products/types";

export type SaleBadgeStyle = "off" | "label" | "percent";

export const PAYMENT_METHODS = [
  { id: "visa", label: "Visa", chip: "VISA" },
  { id: "mastercard", label: "Mastercard", chip: "Mastercard" },
  { id: "amex", label: "American Express", chip: "AMEX" },
  { id: "discover", label: "Discover", chip: "Discover" },
  { id: "paypal", label: "PayPal", chip: "PayPal" },
  { id: "apple_pay", label: "Apple Pay", chip: "Apple Pay" },
  { id: "google_pay", label: "Google Pay", chip: "Google Pay" },
  { id: "klarna", label: "Klarna", chip: "Klarna" },
  { id: "afterpay", label: "Afterpay", chip: "Afterpay" },
] as const;
export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

export const GUARANTEE_ICONS = [
  { id: "truck", label: "Delivery truck" },
  { id: "returns", label: "Returns arrow" },
  { id: "lock", label: "Padlock" },
  { id: "shield", label: "Shield" },
  { id: "leaf", label: "Leaf" },
  { id: "heart", label: "Heart" },
] as const;
export type GuaranteeIcon = (typeof GUARANTEE_ICONS)[number]["id"];

export interface Guarantee {
  icon: GuaranteeIcon;
  text: string;
}

export const MAX_GUARANTEES = 3;
export const BESTSELLER_COUNTS = [3, 5, 10, 20] as const;

export interface ProductBadgeSettings {
  sale: SaleBadgeStyle;
  /** "New" on products created in the last 14 days. */
  newBadge: boolean;
  lowStock: boolean;
  /** "Only N left" at or below this many units. */
  lowStockThreshold: number;
  bestseller: boolean;
  /** The top N products by units sold in the last 90 days. */
  bestsellerCount: number;
  bestsellerLabel: string;
  trustEnabled: boolean;
  paymentMethods: PaymentMethodId[];
  guarantees: Guarantee[];
}

export const PRODUCT_BADGE_DEFAULTS: ProductBadgeSettings = {
  sale: "label",
  newBadge: true,
  lowStock: false,
  lowStockThreshold: 5,
  bestseller: false,
  bestsellerCount: 5,
  bestsellerLabel: "Bestseller",
  trustEnabled: false,
  paymentMethods: ["visa", "mastercard", "amex", "apple_pay", "google_pay"],
  guarantees: [
    { icon: "truck", text: "Fast, tracked delivery" },
    { icon: "returns", text: "30-day returns" },
    { icon: "lock", text: "Secure checkout" },
  ],
};

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizeProductBadgeSettings(
  raw: unknown
): ProductBadgeSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const d = PRODUCT_BADGE_DEFAULTS;
  const methodIds = PAYMENT_METHODS.map((m) => m.id) as string[];
  const iconIds = GUARANTEE_ICONS.map((i) => i.id) as string[];
  const count = Number(r.bestsellerCount);
  const label =
    typeof r.bestsellerLabel === "string"
      ? r.bestsellerLabel.trim().slice(0, 24)
      : "";
  return {
    sale: r.sale === "off" || r.sale === "percent" ? r.sale : "label",
    newBadge: r.newBadge !== false,
    lowStock: r.lowStock === true,
    lowStockThreshold: clampInt(
      r.lowStockThreshold,
      1,
      50,
      d.lowStockThreshold
    ),
    bestseller: r.bestseller === true,
    bestsellerCount: (BESTSELLER_COUNTS as readonly number[]).includes(count)
      ? count
      : d.bestsellerCount,
    bestsellerLabel: label || d.bestsellerLabel,
    trustEnabled: r.trustEnabled === true,
    paymentMethods: Array.isArray(r.paymentMethods)
      ? [
          ...new Set(
            r.paymentMethods.filter((m): m is PaymentMethodId =>
              methodIds.includes(m as string)
            )
          ),
        ]
      : d.paymentMethods,
    guarantees: Array.isArray(r.guarantees)
      ? r.guarantees
          .map((g) => (g ?? {}) as Record<string, unknown>)
          .map((g) => ({
            icon: (iconIds.includes(g.icon as string)
              ? g.icon
              : "shield") as GuaranteeIcon,
            text: typeof g.text === "string" ? g.text.trim().slice(0, 60) : "",
          }))
          .filter((g) => g.text)
          .slice(0, MAX_GUARANTEES)
      : d.guarantees,
  };
}

/** The settings product cards need (the trust badges only show on product pages). */
export type CardBadgeSettings = Pick<
  ProductBadgeSettings,
  | "sale"
  | "newBadge"
  | "lowStock"
  | "lowStockThreshold"
  | "bestseller"
  | "bestsellerLabel"
>;

export function cardBadgeSettings(s: ProductBadgeSettings): CardBadgeSettings {
  return {
    sale: s.sale,
    newBadge: s.newBadge,
    lowStock: s.lowStock,
    lowStockThreshold: s.lowStockThreshold,
    bestseller: s.bestseller,
    bestsellerLabel: s.bestsellerLabel,
  };
}

const NEW_BADGE_WINDOW_DAYS = 14;

/** Units left when every variant is stock-limited and the total is low, else null. */
export function lowStockUnits(
  variants: ProductVariant[],
  threshold: number
): number | null {
  if (variants.length === 0) return null;
  if (variants.some((v) => !v.tracked || v.inventoryPolicy === "continue"))
    return null;
  const units = variants.reduce(
    (sum, v) => sum + Math.max(0, v.inventoryQuantity),
    0
  );
  return units > 0 && units <= threshold ? units : null;
}

export interface CardBadge {
  label: string;
  tone: "accent" | "plain";
}

/** At most two: a status (sold out, sale or new) and a highlight (bestseller or low stock). */
export function productCardBadges(
  product: Product,
  settings: CardBadgeSettings,
  isBestseller: boolean,
  now: number
): CardBadge[] {
  const available = product.variants.some(isVariantAvailable);
  if (!available) return [{ label: "Sold out", tone: "plain" }];
  const badges: CardBadge[] = [];
  const { min, compareAt } = priceRange(product);
  if (settings.sale !== "off" && compareAt !== null && compareAt > min) {
    const percent = Math.round((1 - min / compareAt) * 100);
    badges.push({
      label:
        settings.sale === "percent" && percent > 0
          ? `Save ${percent}%`
          : "Sale",
      tone: "accent",
    });
  } else if (
    settings.newBadge &&
    (now - Date.parse(product.createdAt)) / 86_400_000 < NEW_BADGE_WINDOW_DAYS
  ) {
    badges.push({ label: "New", tone: "plain" });
  }
  const low = settings.lowStock
    ? lowStockUnits(product.variants, settings.lowStockThreshold)
    : null;
  if (low !== null) badges.push({ label: `Only ${low} left`, tone: "plain" });
  else if (settings.bestseller && isBestseller)
    badges.push({ label: settings.bestsellerLabel, tone: "plain" });
  return badges;
}
