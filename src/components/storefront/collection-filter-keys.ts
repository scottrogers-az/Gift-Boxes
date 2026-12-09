// Shopify's storefront filter and sort URL parameters.
export const FILTER_KEYS = {
  availability: "filter.v.availability",
  type: "filter.p.product_type",
  color: "filter.v.option.color",
  priceMin: "filter.v.price.gte",
  priceMax: "filter.v.price.lte",
  sort: "sort_by",
  page: "page",
} as const;

export const SORT_OPTIONS = [
  { value: "manual", label: "Featured" },
  { value: "best-selling", label: "Best selling" },
  { value: "title-ascending", label: "Alphabetically, A–Z" },
  { value: "title-descending", label: "Alphabetically, Z–A" },
  { value: "price-ascending", label: "Price, low to high" },
  { value: "price-descending", label: "Price, high to low" },
  { value: "created-descending", label: "Date, new to old" },
  { value: "created-ascending", label: "Date, old to new" },
] as const;

export interface FacetValue {
  value: string;
  count: number;
}

export interface CollectionFacets {
  types: FacetValue[];
  colors: FacetValue[];
  inStockCount: number;
}
