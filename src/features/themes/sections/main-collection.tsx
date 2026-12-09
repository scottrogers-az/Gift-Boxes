import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ProductCardGrid } from "@/components/products/product-card-grid";
import { RichText } from "@/components/products/rich-text";
import { CollectionFilters } from "@/components/storefront/collection-filters";
import { FILTER_KEYS, type FacetValue } from "@/components/storefront/collection-filter-keys";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { listProducts, type ProductSort } from "@/features/products/server/storefront";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { isProductAvailable } from "@/features/products/variants";
import { colorOptionIndex } from "@/components/products/swatch";
import { settingBool, settingNumber, settingText } from "@/features/themes/settings";
import { searchParam, searchParamList, type SearchParams, type SectionProps } from "@/features/themes/section-contract";
import { toMinor } from "@/lib/money";
import { storeHomeHref } from "@/lib/storefront/home-href";
import type { Product } from "@/features/products/types";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "main-collection",
  name: "Product grid",
  templates: ["collection"],
  main: true,
  settings: [
    { type: "checkbox", id: "show_banner", label: "Show collection title and description", default: true },
    { type: "checkbox", id: "show_image", label: "Show collection image", default: true },
    { type: "range", id: "products_per_page", label: "Products per page", min: 4, max: 48, step: 4, default: 12 },
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 5, step: 1, default: 3 },
    { type: "checkbox", id: "enable_filtering", label: "Enable filtering", default: true },
    { type: "checkbox", id: "enable_sorting", label: "Enable sorting", default: true },
    {
      type: "select",
      id: "filter_layout",
      label: "Filter layout",
      options: [
        { value: "sidebar", label: "Sidebar" },
        { value: "drawer", label: "Drawer" },
      ],
      default: "sidebar",
    },
    SCHEME_SETTING,
    ...paddingSettings(32, 80),
  ],
  presets: [{ name: "Product grid" }],
};

const SORTS: Record<string, ProductSort> = {
  manual: "featured",
  "best-selling": "best-selling",
  "title-ascending": "title-asc",
  "title-descending": "title-desc",
  "price-ascending": "price-asc",
  "price-descending": "price-desc",
  "created-descending": "created-desc",
  "created-ascending": "created-asc",
};

function facetCounts(values: string[]): FacetValue[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value));
}

function productColors(product: Product): string[] {
  const index = colorOptionIndex(product);
  return index >= 0 ? product.options[index].values : [];
}

function pageHref(params: SearchParams, page: number): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : value ? [value] : []) next.append(key, v);
  }
  if (page > 1) next.set(FILTER_KEYS.page, String(page));
  else next.delete(FILTER_KEYS.page);
  const query = next.toString();
  return query ? `?${query}` : "?";
}

function priceParam(params: SearchParams, key: string, currency: string): number | undefined {
  const raw = Number(searchParam(params, key));
  return searchParam(params, key) && Number.isFinite(raw) && raw >= 0 ? toMinor(raw, currency) : undefined;
}

export async function Component({ section, context }: SectionProps) {
  const s = section.settings;
  const collection = context.collection ?? null;
  const params = context.searchParams;
  const { currencyCode } = await getStoreSettings();
  const handle = collection?.handle;

  const { products: base } = await listProducts({ collection: handle });
  const colors = searchParamList(params, FILTER_KEYS.color);
  const sortKey = searchParam(params, FILTER_KEYS.sort);
  const { products: sorted } = await listProducts({
    collection: handle,
    sort: Object.hasOwn(SORTS, sortKey) ? SORTS[sortKey] : undefined,
    filters: {
      available: searchParam(params, FILTER_KEYS.availability) === "1",
      productTypes: searchParamList(params, FILTER_KEYS.type),
      minPrice: priceParam(params, FILTER_KEYS.priceMin, currencyCode),
      maxPrice: priceParam(params, FILTER_KEYS.priceMax, currencyCode),
    },
  });
  const filtered = colors.length ? sorted.filter((p) => productColors(p).some((c) => colors.includes(c))) : sorted;

  const perPage = settingNumber(s, "products_per_page", 12);
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(searchParam(params, FILTER_KEYS.page), 10) || 1));
  const visible = filtered.slice((page - 1) * perPage, page * perPage);

  const facets = {
    types: facetCounts(base.map((p) => p.productType ?? "").filter(Boolean)),
    colors: facetCounts(base.flatMap(productColors)),
    inStockCount: base.filter(isProductAvailable).length,
  };
  const title = collection?.title ?? "Products";
  const image = settingBool(s, "show_image") ? collection?.image : null;

  return (
    <SectionShell settings={s}>
      {settingBool(s, "show_banner") && (
        <header className={cn("mb-10 grid items-end gap-8", image && "md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]")}>
          <div>
            <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted-foreground">
              <Link href={storeHomeHref()} className="hover:text-foreground">
                Home
              </Link>
              <span className="mx-2" aria-hidden>
                /
              </span>
              <Link href="/collections" className="hover:text-foreground">
                Collections
              </Link>
            </nav>
            <h1 className="h-display">{title}</h1>
            {collection?.descriptionHtml && (
              <RichText html={collection.descriptionHtml} className="rte mt-5 max-w-xl text-base text-muted-foreground" />
            )}
          </div>
          {image && (
            <div className="relative hidden aspect-[16/10] overflow-hidden rounded-[var(--media-radius)] bg-muted md:block">
              <Image {...imageProps(image.src)} alt={image.alt || title} fill priority sizes="40vw" className="object-cover" />
            </div>
          )}
        </header>
      )}

      <CollectionFilters
        facets={facets}
        total={filtered.length}
        layout={settingText(s, "filter_layout") === "drawer" ? "drawer" : "sidebar"}
        showFilters={settingBool(s, "enable_filtering")}
        showSort={settingBool(s, "enable_sorting")}
      >
        {visible.length === 0 ? (
          <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3 text-center">
            <p className="h4">{base.length === 0 ? "No products here yet." : "No products match these filters."}</p>
            {base.length > 0 && <p className="text-sm text-muted-foreground">Try removing a filter.</p>}
          </div>
        ) : (
          <ProductCardGrid products={visible} columns={settingNumber(s, "columns", 3)} priorityCount={3} />
        )}

        {pageCount > 1 && (
          <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-1">
            {page > 1 && (
              <Link href={pageHref(params, page - 1)} className="btn btn-outline h-10 px-4 text-sm" scroll>
                Previous
              </Link>
            )}
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <Link
                key={n}
                href={pageHref(params, n)}
                aria-current={n === page ? "page" : undefined}
                className={cn(
                  "flex size-10 items-center justify-center rounded-full text-sm",
                  n === page ? "bg-foreground text-background" : "hover:bg-muted",
                )}
              >
                {n}
              </Link>
            ))}
            {page < pageCount && (
              <Link href={pageHref(params, page + 1)} className="btn btn-outline h-10 px-4 text-sm">
                Next
              </Link>
            )}
          </nav>
        )}
      </CollectionFilters>
    </SectionShell>
  );
}
