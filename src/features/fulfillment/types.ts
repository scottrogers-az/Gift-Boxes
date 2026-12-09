import type { IsoDateTime } from "@/features/shared/types";

export type FulfillmentModel = "own" | "cj" | "printful";
export type SupplierProvider = Exclude<FulfillmentModel, "own">;
export type SupplierOrderMode = "review" | "auto";

export function isSupplierProvider(value: unknown): value is SupplierProvider {
  return value === "cj" || value === "printful";
}

export const FULFILLMENT_MODEL_INFO: Record<FulfillmentModel, { label: string; supplier: string | null; description: string }> = {
  own: {
    label: "Own inventory",
    supplier: null,
    description: "You hold the stock and ship orders yourself, adding tracking in the admin.",
  },
  cj: {
    label: "Dropshipping",
    supplier: "CJ Dropshipping",
    description: "Import products from CJ's catalogue. CJ ships each order and tracking comes back automatically.",
  },
  printful: {
    label: "Print on demand",
    supplier: "Printful",
    description: "Design products in Printful and import them. Printful prints and ships each order to order.",
  },
};

/** Display half of the connection; credentials live in `private/supplierConnection`. */
export interface FulfillmentSettings {
  model: FulfillmentModel;
  orderMode: SupplierOrderMode;
  accountName: string | null;
  keyLast4: string | null;
  webhookReady: boolean;
  connectedAt: IsoDateTime | null;
}

/** Links an imported variant to the supplier's variant. */
export interface SupplierVariantLink {
  provider: SupplierProvider;
  productId: string;
  variantId: string;
  /** What the supplier charges, in `costCurrency` minor units. */
  cost: number | null;
  costCurrency: string;
  syncedAt: IsoDateTime;
}

export type SupplierOrderStatus =
  | "draft"
  | "submitted"
  | "in_production"
  | "shipped"
  | "cancelled"
  | "failed";

export interface SupplierOrder {
  orderId: string;
  provider: SupplierProvider;
  status: SupplierOrderStatus;
  externalOrderId: string | null;
  /** Provider-specific id needed later, e.g. CJ's shipment order id for paying. */
  externalRef: string | null;
  /** Test-mode orders go to CJ's sandbox or stay Printful drafts, so nothing is charged. */
  test: boolean;
  /** Supplier's charge for the order, in `costCurrency` minor units, once known. */
  cost: number | null;
  costCurrency: string | null;
  error: string | null;
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  /** Set just before a create call, so a lost response is only looked for when one may exist. */
  createAttemptedAt: IsoDateTime | null;
  /** The store order has been fulfilled from this supplier shipment (so tracking was emailed). */
  storeFulfilled: boolean;
  /** A full refund asked for a cancel that couldn't run yet (a send was in flight); the sync retries it. */
  cancelRequested: boolean;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export const OPEN_SUPPLIER_ORDER_STATUSES: readonly SupplierOrderStatus[] = ["draft", "submitted", "in_production", "failed"];
