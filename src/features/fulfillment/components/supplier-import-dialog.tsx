"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { imageProps } from "@/lib/images";
import { formatMoney } from "@/lib/money";
import { useCurrency } from "@/context/currency-context";
import {
  browseSupplierProductsAction,
  importSupplierProductAction,
  type BrowseResult,
} from "@/features/fulfillment/server/import-actions";
import { FULFILLMENT_MODEL_INFO, type SupplierProvider } from "@/features/fulfillment/types";
import { DEFAULT_MARKUP, clampMarkup, markedUpPrice } from "@/features/fulfillment/pricing";

export function SupplierImportDialog({
  provider,
  open,
  onOpenChange,
}: {
  provider: SupplierProvider;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const supplier = FULFILLMENT_MODEL_INFO[provider].supplier;
  const searchable = provider === "cj";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [markup, setMarkup] = useState(String(DEFAULT_MARKUP));
  const [result, setResult] = useState<BrowseResult | null>(null);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState<string | null>(null);
  const [imported, setImported] = useState<Set<string>>(new Set());
  const [loading, startLoading] = useTransition();
  // Paging follows the search that produced the results, not whatever is typed in the box now.
  const [searched, setSearched] = useState("");
  const markupValue = clampMarkup(Number(markup));

  function load(nextPage: number, q = searched) {
    setError("");
    startLoading(async () => {
      try {
        const res = await browseSupplierProductsAction(q, nextPage);
        if (!res.ok) return setError(res.error);
        setResult(res);
        setPage(nextPage);
        setSearched(q);
      } catch {
        setError("Couldn't load the supplier's products. Try again.");
      }
    });
  }

  useEffect(() => {
    // Printful lists the store's own products, so there is nothing to type before the first page.
    if (open && !searchable && !result) load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function importProduct(id: string) {
    setError("");
    setImporting(id);
    try {
      const res = await importSupplierProductAction(id, markupValue);
      if (!res.ok) return setError(res.error);
      setImported((prev) => new Set(prev).add(id));
      router.refresh();
    } catch {
      setError("Couldn't import the product. Try again.");
    } finally {
      setImporting(null);
    }
  }

  const priced = (cost: number | null) => (cost === null ? null : formatMoney(markedUpPrice(cost, markupValue), currency));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import from {supplier}</DialogTitle>
          <DialogDescription>
            {searchable
              ? "Search CJ's catalogue. Products are added as drafts with stock synced from CJ."
              : "Products you've designed in your Printful Manual order / API store. They're added as drafts."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-2">
          {searchable && (
            <form
              className="flex min-w-60 flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                load(1, query);
              }}
            >
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products, e.g. water bottle" />
              <Button type="submit" variant="outline" disabled={loading}>
                <Search />
                Search
              </Button>
            </form>
          )}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {provider === "printful" ? "Markup if no retail price" : "Markup on cost"}
            <Input
              type="number"
              min={1}
              max={20}
              step={0.1}
              value={markup}
              onChange={(e) => setMarkup(e.target.value)}
              className="h-8 w-20"
            />
            ×
          </label>
        </div>

        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

        <div className="max-h-[55vh] min-h-40 overflow-y-auto">
          {loading && !result ? (
            <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </p>
          ) : !result ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Search to see products.</p>
          ) : result.products.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {searchable ? "No products match that search." : "No products in your Printful store yet."}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {result.products.map((p) => {
                const done = p.imported || imported.has(p.id);
                return (
                  <li key={p.id} className="flex flex-col overflow-hidden rounded-lg border">
                    <div className="relative aspect-square bg-neutral-50 dark:bg-neutral-900">
                      {p.image && <Image {...imageProps(p.image)} alt="" fill className="object-cover" sizes="240px" />}
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-3">
                      <p className="line-clamp-2 text-sm font-medium">{p.title}</p>
                      {p.cost !== null && (
                        <p className="text-xs text-muted-foreground">
                          Cost {formatMoney(p.cost, p.currency)} · Sells at {priced(p.cost)}
                          {p.stock !== null && ` · ${p.stock} in stock`}
                        </p>
                      )}
                      <Button
                        size="sm"
                        variant={done ? "ghost" : "outline"}
                        className="mt-auto"
                        disabled={done || importing !== null}
                        onClick={() => importProduct(p.id)}
                      >
                        {done ? (
                          <>
                            <Check /> In your store
                          </>
                        ) : importing === p.id ? (
                          <>
                            <Loader2 className="animate-spin" /> Importing…
                          </>
                        ) : (
                          "Import"
                        )}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {result && result.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <Button size="sm" variant="outline" disabled={loading || page <= 1} onClick={() => load(page - 1)}>
              Previous
            </Button>
            Page {page} of {result.totalPages}
            <Button size="sm" variant="outline" disabled={loading || page >= result.totalPages} onClick={() => load(page + 1)}>
              Next
            </Button>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          Supplier costs are in USD
          {provider === "printful" && " and exclude print placements and plan discounts, so treat them as estimates"}. Check
          prices{currency !== "USD" && ` (your store sells in ${currency})`} before publishing.
        </p>
      </DialogContent>
    </Dialog>
  );
}
