import { isSupplierProvider, type SupplierVariantLink } from "./types";

type Raw = Record<string, unknown>;

function text(value: unknown, max: number): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "";
}

export function normalizeSupplierLink(value: unknown): SupplierVariantLink | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Raw;
  const productId = text(raw.productId, 128);
  const variantId = text(raw.variantId, 128);
  if (!isSupplierProvider(raw.provider) || !productId || !variantId) return null;
  const cost = typeof raw.cost === "number" && Number.isFinite(raw.cost) && raw.cost >= 0 ? Math.round(raw.cost) : null;
  const costCurrency = /^[A-Z]{3}$/.test(text(raw.costCurrency, 3)) ? text(raw.costCurrency, 3) : "USD";
  const syncedAt = typeof raw.syncedAt === "string" && !Number.isNaN(Date.parse(raw.syncedAt)) ? raw.syncedAt : new Date(0).toISOString();
  return { provider: raw.provider, productId, variantId, cost, costCurrency, syncedAt };
}
