"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { swatchColor } from "@/components/products/swatch";
import { useCurrency } from "@/context/currency-context";
import { cn } from "@/lib/utils";
import { FILTER_KEYS, SORT_OPTIONS, type CollectionFacets } from "./collection-filter-keys";

interface CollectionFiltersProps {
  facets: CollectionFacets;
  total: number;
  layout: "sidebar" | "drawer";
  showFilters: boolean;
  showSort: boolean;
  children: React.ReactNode;
}

export function CollectionFilters({ facets, total, layout, showFilters, showSort, children }: CollectionFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const currency = useCurrency();
  const [pending, startTransition] = useTransition();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selected = (key: string) => params.getAll(key);
  const activeCount =
    (params.get(FILTER_KEYS.availability) ? 1 : 0) +
    selected(FILTER_KEYS.type).length +
    selected(FILTER_KEYS.color).length +
    (params.get(FILTER_KEYS.priceMin) ? 1 : 0) +
    (params.get(FILTER_KEYS.priceMax) ? 1 : 0);

  function update(mutate: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(params.toString());
    mutate(next);
    next.delete(FILTER_KEYS.page);
    const query = next.toString();
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function toggleValue(key: string, value: string) {
    update((next) => {
      const values = next.getAll(key);
      next.delete(key);
      const updated = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
      for (const v of updated) next.append(key, v);
    });
  }

  function setValue(key: string, value: string) {
    update((next) => (value ? next.set(key, value) : next.delete(key)));
  }

  function clearAll() {
    update((next) => {
      for (const key of [FILTER_KEYS.availability, FILTER_KEYS.type, FILTER_KEYS.color, FILTER_KEYS.priceMin, FILTER_KEYS.priceMax]) {
        next.delete(key);
      }
    });
  }

  const panel = (
    <div className="space-y-8 text-sm">
      <FilterGroup title="Availability">
        <label className="flex cursor-pointer items-center gap-2.5">
          <Checkbox
            checked={params.get(FILTER_KEYS.availability) === "1"}
            onCheckedChange={(c) => setValue(FILTER_KEYS.availability, c === true ? "1" : "")}
          />
          <span>In stock</span>
          <span className="text-muted-foreground">({facets.inStockCount})</span>
        </label>
      </FilterGroup>

      <FilterGroup title="Price">
        <PriceRange
          key={`${params.get(FILTER_KEYS.priceMin)}-${params.get(FILTER_KEYS.priceMax)}`}
          currency={currency}
          min={params.get(FILTER_KEYS.priceMin) ?? ""}
          max={params.get(FILTER_KEYS.priceMax) ?? ""}
          onApply={(min, max) =>
            update((next) => {
              if (min) next.set(FILTER_KEYS.priceMin, min);
              else next.delete(FILTER_KEYS.priceMin);
              if (max) next.set(FILTER_KEYS.priceMax, max);
              else next.delete(FILTER_KEYS.priceMax);
            })
          }
        />
      </FilterGroup>

      {facets.types.length > 1 && (
        <FilterGroup title="Product type">
          <div className="space-y-2.5">
            {facets.types.map(({ value, count }) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={selected(FILTER_KEYS.type).includes(value)}
                  onCheckedChange={() => toggleValue(FILTER_KEYS.type, value)}
                />
                <span>{value}</span>
                <span className="text-muted-foreground">({count})</span>
              </label>
            ))}
          </div>
        </FilterGroup>
      )}

      {facets.colors.length > 0 && (
        <FilterGroup title="Colour">
          <div className="flex flex-wrap gap-2">
            {facets.colors.map(({ value, count }) => {
              const active = selected(FILTER_KEYS.color).includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => toggleValue(FILTER_KEYS.color, value)}
                  aria-pressed={active}
                  className={cn(
                    "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 transition-colors",
                    active ? "border-foreground" : "border-border hover:border-foreground/50",
                  )}
                >
                  <span
                    className="size-5 rounded-full border border-border"
                    style={{ background: swatchColor(value) ?? "var(--muted)" }}
                    aria-hidden
                  />
                  {value}
                  <span className="text-muted-foreground">({count})</span>
                </button>
              );
            })}
          </div>
        </FilterGroup>
      )}

      {activeCount > 0 && (
        <button type="button" onClick={clearAll} className="inline-flex items-center gap-1.5 underline underline-offset-4">
          <X className="size-3.5" /> Clear all
        </button>
      )}
    </div>
  );

  const sidebar = showFilters && layout === "sidebar";

  return (
    <div>
      <div className="mb-8 flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-4">
          {showFilters && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={cn("btn btn-outline h-10 px-4 text-sm", sidebar && "md:hidden")}
            >
              <SlidersHorizontal className="size-4" />
              Filter{activeCount ? ` (${activeCount})` : ""}
            </button>
          )}
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {total} {total === 1 ? "product" : "products"}
          </p>
        </div>
        {showSort && (
          <label className="flex items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">Sort by</span>
            <select
              value={params.get(FILTER_KEYS.sort) ?? "manual"}
              onChange={(e) => setValue(FILTER_KEYS.sort, e.target.value === "manual" ? "" : e.target.value)}
              className="h-10 rounded-[var(--button-radius,999px)] border border-input bg-background px-4 pr-8 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className={cn(sidebar && "md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-12")}>
        {sidebar && (
          <aside className="hidden md:block" aria-label="Filters">
            <div className="sticky top-28">{panel}</div>
          </aside>
        )}
        <div className={cn("transition-opacity", pending && "opacity-50")}>{children}</div>
      </div>

      {showFilters && (
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="left" className="w-[88vw] max-w-sm">
            <SheetHeader className="border-b border-border px-6 py-5">
              <SheetTitle className="h4">Filter</SheetTitle>
            </SheetHeader>
            <div className="overflow-y-auto px-6 pb-8">{panel}</div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

function PriceRange({
  currency,
  min,
  max,
  onApply,
}: {
  currency: string;
  min: string;
  max: string;
  onApply: (min: string, max: string) => void;
}) {
  const [from, setFrom] = useState(min);
  const [to, setTo] = useState(max);
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(from.trim(), to.trim());
      }}
    >
      <label className="flex-1 space-y-1">
        <span className="block text-xs text-muted-foreground">From ({currency})</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          onBlur={() => (from !== min || to !== max) && onApply(from.trim(), to.trim())}
          className="h-10 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="flex-1 space-y-1">
        <span className="block text-xs text-muted-foreground">To ({currency})</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onBlur={() => (from !== min || to !== max) && onApply(from.trim(), to.trim())}
          className="h-10 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
    </form>
  );
}
