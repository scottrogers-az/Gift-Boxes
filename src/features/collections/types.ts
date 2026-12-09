import type { Image, IsoDateTime, Seo } from "@/features/shared/types";

export type CollectionSortOrder =
  | "manual"
  | "best-selling"
  | "alpha-asc"
  | "alpha-desc"
  | "price-asc"
  | "price-desc"
  | "created-desc"
  | "created";

export type CollectionRuleColumn =
  | "title"
  | "type"
  | "vendor"
  | "tag"
  | "variant_price"
  | "variant_compare_at_price"
  | "variant_weight"
  | "variant_inventory";

export type CollectionRuleRelation =
  | "equals"
  | "not_equals"
  | "greater_than"
  | "less_than"
  | "starts_with"
  | "ends_with"
  | "contains"
  | "not_contains";

export interface CollectionRule {
  column: CollectionRuleColumn;
  relation: CollectionRuleRelation;
  condition: string;
}

export interface CollectionRuleSet {
  /** true = product matches any rule, false = must match all. */
  appliedDisjunctively: boolean;
  rules: CollectionRule[];
}

export interface Collection {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  image: Image | null;
  sortOrder: CollectionSortOrder;
  /** Present only on automated collections; manual membership lives on Product.collectionIds. */
  rules?: CollectionRuleSet;
  /** Product ids in manual sort position; members missing from it sort last. */
  productOrder: string[];
  seo: Seo;
  publishedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export type CollectionInput = Omit<Collection, "id" | "createdAt" | "updatedAt">;

export const COLLECTION_SORT_OPTIONS: { value: CollectionSortOrder; label: string }[] = [
  { value: "manual", label: "Manually" },
  { value: "best-selling", label: "Best selling" },
  { value: "alpha-asc", label: "Product title A–Z" },
  { value: "alpha-desc", label: "Product title Z–A" },
  { value: "price-desc", label: "Highest price" },
  { value: "price-asc", label: "Lowest price" },
  { value: "created-desc", label: "Newest" },
  { value: "created", label: "Oldest" },
];
