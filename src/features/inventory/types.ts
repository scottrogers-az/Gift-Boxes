import type { IsoDateTime, MailingAddress } from "@/features/shared/types";

export interface InventoryLocation {
  id: string;
  name: string;
  address: MailingAddress | null;
  isDefault: boolean;
  active: boolean;
}

export interface InventoryLevel {
  productId: string;
  variantId: string;
  locationId: string;
  available: number;
  updatedAt: IsoDateTime;
}

export type InventoryAdjustmentReason =
  | "received"
  | "correction"
  | "sold"
  | "restock"
  | "returned"
  | "damaged"
  | "other";

export interface InventoryAdjustment {
  id: string;
  productId: string;
  variantId: string;
  locationId: string;
  delta: number;
  reason: InventoryAdjustmentReason;
  orderId: string | null;
  createdAt: IsoDateTime;
}
