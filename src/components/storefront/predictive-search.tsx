"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { predictiveSearch, type PredictiveResults } from "@/features/themes/server/search-actions";
import { useFormatMoney } from "@/context/currency-context";

const EMPTY: PredictiveResults = { products: [], collections: [], pages: [] };

export function PredictiveSearch({ onClose, autoFocus = true }: { onClose?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const formatMoney = useFormatMoney();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PredictiveResults>(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(EMPTY);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      predictiveSearch(q)
        .then((r) => !cancelled && setResults(r))
        .catch(() => !cancelled && setResults(EMPTY))
        .finally(() => !cancelled && setLoading(false));
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const q = query.trim();
  const hasResults = results.products.length + results.collections.length + results.pages.length > 0;
  const searchHref = `/search?q=${encodeURIComponent(q)}`;

  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (!q) return;
          onClose?.();
          router.push(searchHref);
        }}
        className="flex items-center gap-3 border-b border-foreground/80 pb-2"
      >
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose?.()}
          placeholder="Search products, collections and pages"
          aria-label="Search"
          aria-controls={listId}
          aria-autocomplete="list"
          className="h-10 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
          maxLength={100}
        />
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close search" className="rounded-full p-2 hover:bg-muted">
            <X className="size-5" />
          </button>
        )}
      </form>

      <div id={listId} aria-live="polite">
        {q.length >= 2 && (
          <div className="grid gap-8 py-6 md:grid-cols-[1fr_2fr]">
            {!hasResults && !loading && (
              <p className="text-sm text-muted-foreground md:col-span-2">No results for “{q}”.</p>
            )}
            {(results.collections.length > 0 || results.pages.length > 0) && (
              <div className="space-y-6">
                {results.collections.length > 0 && (
                  <ResultGroup title="Collections">
                    {results.collections.map((c) => (
                      <Link key={c.handle} href={`/collections/${c.handle}`} onClick={onClose} className="block py-1 hover:underline">
                        {c.title}
                      </Link>
                    ))}
                  </ResultGroup>
                )}
                {results.pages.length > 0 && (
                  <ResultGroup title="Pages">
                    {results.pages.map((p) => (
                      <Link key={p.handle} href={`/pages/${p.handle}`} onClick={onClose} className="block py-1 hover:underline">
                        {p.title}
                      </Link>
                    ))}
                  </ResultGroup>
                )}
              </div>
            )}
            {results.products.length > 0 && (
              <ResultGroup title="Products">
                <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {results.products.map((p) => (
                    <li key={p.handle}>
                      <Link href={`/products/${p.handle}`} onClick={onClose} className="group block">
                        <div className="relative mb-2 aspect-[4/5] overflow-hidden rounded-[var(--media-radius)] bg-muted">
                          {p.image && (
                            <Image {...imageProps(p.image)} alt="" fill sizes="160px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                          )}
                        </div>
                        <p className="text-sm leading-snug">{p.title}</p>
                        <p className="text-sm text-muted-foreground">{formatMoney(p.price)}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </ResultGroup>
            )}
            {hasResults && (
              <Link
                href={searchHref}
                onClick={onClose}
                className="inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline md:col-span-2"
              >
                Search for “{q}” <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-3">{title}</p>
      {children}
    </div>
  );
}
