import "server-only";

import { listCollections, listProducts } from "@/features/products/server/storefront";
import { listPages } from "@/features/content/server/pages";
import { stripHtml } from "@/features/products/sanitize-html";
import { markdownToPlainText } from "@/features/content/markdown";
import type { Product } from "@/features/products/types";
import type { Collection } from "@/features/collections/types";

export interface PageHit {
  handle: string;
  title: string;
  excerpt: string;
}

export interface SearchResults {
  query: string;
  products: Product[];
  collections: Collection[];
  pages: PageHit[];
}

export const MAX_QUERY_LENGTH = 100;

function terms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
}

function matches(haystack: string, words: string[]): boolean {
  const text = haystack.toLowerCase();
  return words.every((w) => text.includes(w));
}

function score(title: string, words: string[]): number {
  const t = title.toLowerCase();
  return words.reduce((s, w) => s + (t.startsWith(w) ? 3 : t.includes(w) ? 2 : 0), 0);
}

/** Storefront search over active products (title, tags, type, vendor), collections and pages. */
export async function searchStorefront(rawQuery: string): Promise<SearchResults> {
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);
  const words = terms(query);
  if (words.length === 0) return { query, products: [], collections: [], pages: [] };

  const [{ products }, collections, { pages }] = await Promise.all([listProducts(), listCollections(), listPages()]);

  const productHits = products
    .filter((p) =>
      matches(
        [p.title, p.productType ?? "", p.vendor ?? "", p.tags.join(" "), p.options.flatMap((o) => o.values).join(" ")].join(" "),
        words,
      ),
    )
    .sort((a, b) => score(b.title, words) - score(a.title, words));

  const collectionHits = collections.filter((c) => matches(`${c.title} ${stripHtml(c.descriptionHtml)}`, words));

  const pageHits = pages
    .filter((p) => p.published && matches(`${p.title} ${p.body}`, words))
    .map((p) => ({
      handle: p.handle,
      title: p.title,
      excerpt: markdownToPlainText(p.body).replace(/\s+/g, " ").slice(0, 160),
    }));

  return { query, products: productHits, collections: collectionHits, pages: pageHits };
}
