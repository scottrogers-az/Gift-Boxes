import type { SupplierOrderStatus } from "@/features/fulfillment/types";

export class SupplierApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
    readonly code: string | number | null = null,
  ) {
    super(message);
    this.name = "SupplierApiError";
  }
}

export interface ConnectResult<C> {
  credentials: C;
  accountName: string | null;
}

/** Money is in minor units of `currency` throughout. */
export interface SupplierProductSummary {
  id: string;
  title: string;
  image: string | null;
  cost: number | null;
  currency: string;
  stock: number | null;
}

export interface SupplierVariantDetail {
  id: string;
  optionValues: string[];
  sku: string | null;
  image: string | null;
  cost: number | null;
  /** Supplier's suggested or configured selling price, if any. */
  retailPrice: number | null;
  weightGrams: number | null;
  stock: number | null;
  available: boolean;
}

export interface SupplierProductDetail {
  id: string;
  title: string;
  descriptionHtml: string;
  images: string[];
  options: { name: string; values: string[] }[];
  variants: SupplierVariantDetail[];
  currency: string;
}

export interface SupplierRecipient {
  name: string;
  address1: string;
  address2: string | null;
  city: string;
  provinceCode: string | null;
  province: string | null;
  countryCode: string;
  country: string | null;
  zip: string | null;
  phone: string | null;
  email: string | null;
}

export interface SupplierOrderLine {
  variantId: string;
  quantity: number;
  /** What the customer paid per unit, in minor units. */
  unitPrice: number;
}

export interface SupplierOrderSnapshot {
  externalOrderId: string | null;
  /** Provider-specific id needed later, e.g. CJ's shipment order id for paying. */
  externalRef: string | null;
  status: SupplierOrderStatus;
  cost: number | null;
  currency: string;
  error: string | null;
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
}

export function toMinor(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function fromMinor(value: number): string {
  return (value / 100).toFixed(2);
}

export function str(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
