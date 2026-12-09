import type { MinorUnits } from "@/lib/money";
import type { Image, IsoDateTime, Seo } from "@/features/shared/types";
import type { SupplierVariantLink } from "@/features/fulfillment/types";

export type ProductStatus = "active" | "draft" | "archived";
export type InventoryPolicy = "deny" | "continue";
export type WeightUnit = "g" | "kg" | "lb" | "oz";

export const PRODUCT_STATUSES: ProductStatus[] = ["active", "draft", "archived"];
export const WEIGHT_UNITS: WeightUnit[] = ["g", "kg", "lb", "oz"];
export const MAX_PRODUCT_OPTIONS = 3;

export interface ProductOption {
  name: string;
  values: string[];
}

/** `src` is a `/sample/...` path, a Firebase Storage URL or an external https URL. */
export interface ProductMedia extends Image {
  id: string;
}

export interface ProductVariant {
  id: string;
  title: string;
  /** One value per product option, in option order. Empty for the single default variant. */
  optionValues: string[];
  price: MinorUnits;
  compareAtPrice: MinorUnits | null;
  sku: string | null;
  barcode: string | null;
  inventoryQuantity: number;
  inventoryPolicy: InventoryPolicy;
  tracked: boolean;
  weight: number | null;
  weightUnit: WeightUnit;
  requiresShipping: boolean;
  imageId: string | null;
  /** Set on products imported from the store's supplier. */
  supplier?: SupplierVariantLink | null;
}

export interface Product {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  status: ProductStatus;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  /** Empty for products without options (Shopify's "Default Title" variant). */
  options: ProductOption[];
  variants: ProductVariant[];
  media: ProductMedia[];
  collectionIds: string[];
  seo: Seo;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export type ProductInput = Omit<Product, "id" | "createdAt" | "updatedAt">;
