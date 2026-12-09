import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime } from "@/features/shared/types";

export type DiscountValueType = "percentage" | "fixed_amount";
export type DiscountStatus = "active" | "scheduled" | "expired";

export interface DiscountAppliesTo {
  type: "all" | "products" | "collections";
  productIds: string[];
  collectionIds: string[];
}

export type DiscountMinimumRequirement =
  | { type: "none" }
  | { type: "subtotal"; amount: MinorUnits }
  | { type: "quantity"; quantity: number };

export interface DiscountCombinesWith {
  orderDiscounts: boolean;
  productDiscounts: boolean;
  shippingDiscounts: boolean;
}

export interface DiscountCode {
  id: string;
  code: string;
  title: string;
  valueType: DiscountValueType;
  /** Percentage 0-100, or minor units when valueType is "fixed_amount". */
  value: number;
  appliesTo: DiscountAppliesTo;
  minimumRequirement: DiscountMinimumRequirement;
  usageLimit: number | null;
  oncePerCustomer: boolean;
  usageCount: number;
  combinesWith: DiscountCombinesWith;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime | null;
  stripeCouponId: string | null;
  stripePromotionCodeId: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
