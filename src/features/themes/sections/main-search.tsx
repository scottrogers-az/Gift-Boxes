import Link from "next/link";
import { Search } from "lucide-react";
import { ProductCardGrid } from "@/components/products/product-card-grid";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { MAX_QUERY_LENGTH, searchStorefront } from "@/features/themes/server/search";
import { settingNumber } from "@/features/themes/settings";
import { searchParam, type SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

const MAX_RESULTS = 48;

export const schema: SectionSchema = {
  type: "main-search",
  name: "Search results",
  templates: ["search"],
  main: true,
  settings: [
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 5, step: 1, default: 4 },
    SCHEME_SETTING,
    ...paddingSettings(40, 96),
  ],
  presets: [{ name: "Search results" }],
};

export async function Component({ section, context }: SectionProps) {
  const s = section.settings;
  const query = searchParam(context.searchParams, "q").slice(0, MAX_QUERY_LENGTH);
  const results = await searchStorefront(query);
  const total = results.products.length + results.collections.length + results.pages.length;

  return (
    <SectionShell settings={s}>
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="h-display">{query ? "Search results" : "Search"}</h1>
        <form action="/search" role="search" className="mt-8 flex items-center gap-3 rounded-[var(--button-radius)] border border-input bg-background p-1.5 pl-5 focus-within:border-foreground">
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <label htmlFor="search-page-q" className="sr-only">
            Search
          </label>
          <input
            id="search-page-q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search our store"
            maxLength={MAX_QUERY_LENGTH}
            className="h-10 min-w-0 flex-1 bg-transparent outline-none"
          />
          <button type="submit" className="btn btn-primary h-10 px-5 text-sm">
            Search
          </button>
        </form>
        {query && (
          <p className="mt-5 text-sm text-muted-foreground" aria-live="polite">
            {total} {total === 1 ? "result" : "results"} for “{query}”
          </p>
        )}
      </div>

      {query && total === 0 && (
        <div className="mt-16 text-center">
          <p className="text-muted-foreground">Check the spelling or try a different word.</p>
          <Link href="/collections/all" className="btn btn-outline mt-6 h-11 px-6">
            Browse all products
          </Link>
        </div>
      )}

      {results.products.length > 0 && (
        <section className="mt-16" aria-labelledby="search-products">
          <h2 id="search-products" className="eyebrow mb-6">
            Products
          </h2>
          <ProductCardGrid products={results.products.slice(0, MAX_RESULTS)} columns={settingNumber(s, "columns", 4)} priorityCount={4} />
        </section>
      )}

      {(results.collections.length > 0 || results.pages.length > 0) && (
        <section className="mt-16 grid gap-10 border-t border-border pt-10 md:grid-cols-2" aria-label="Other results">
          {results.collections.length > 0 && (
            <div>
              <h2 className="eyebrow mb-4">Collections</h2>
              <ul className="space-y-3">
                {results.collections.map((c) => (
                  <li key={c.id}>
                    <Link href={`/collections/${c.handle}`} className="h4 hover:underline">
                      {c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {results.pages.length > 0 && (
            <div>
              <h2 className="eyebrow mb-4">Pages</h2>
              <ul className="space-y-5">
                {results.pages.map((p) => (
                  <li key={p.handle}>
                    <Link href={`/pages/${p.handle}`} className="h4 hover:underline">
                      {p.title}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.excerpt}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </SectionShell>
  );
}
