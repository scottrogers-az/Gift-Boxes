"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface ResourceColumn<T> {
  id: string;
  header: React.ReactNode;
  cell: (item: T) => React.ReactNode;
  className?: string;
}

export interface ResourceTab {
  id: string;
  label: string;
}

interface ResourceListProps<T> {
  items: T[];
  columns: ResourceColumn<T>[];
  getId: (item: T) => string;
  rowHref?: (item: T) => string;
  tabs?: ResourceTab[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Adds the checkbox column; bulk actions receive the selected ids. */
  selectable?: boolean;
  bulkActions?: (selectedIds: string[], clear: () => void) => React.ReactNode;
  emptyState?: React.ReactNode;
  pagination?: React.ReactNode;
  loading?: boolean;
}

export function ResourceList<T>({
  items,
  columns,
  getId,
  rowHref,
  tabs,
  activeTab,
  onTabChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search",
  selectable = false,
  bulkActions,
  emptyState,
  pagination,
  loading = false,
}: ResourceListProps<T>) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const ids = items.map(getId);
  const selectedIds = ids.filter((id) => selected.has(id));
  const allSelected = ids.length > 0 && selectedIds.length === ids.length;
  const someSelected = selectedIds.length > 0 && !allSelected;
  const clear = () => setSelected(new Set());

  function toggle(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const hasToolbar = (tabs && tabs.length > 0) || onSearchChange;
  const colSpan = columns.length + (selectable ? 1 : 0);

  return (
    <div className="overflow-hidden rounded-xl bg-card shadow-[0_1px_0_0_rgba(0,0,0,0.05)] ring-1 ring-black/[0.08] dark:ring-white/10">
      {hasToolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5">
          {tabs && tabs.length > 0 && (
            <div role="tablist" className="flex flex-wrap gap-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={tab.id === activeTab}
                  onClick={() => {
                    clear();
                    onTabChange?.(tab.id);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
                    tab.id === activeTab
                      ? "bg-neutral-200/80 text-foreground dark:bg-neutral-800"
                      : "text-muted-foreground hover:bg-black/5 dark:hover:bg-white/5",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          {onSearchChange && (
            <label className="relative ml-auto block w-full sm:w-64">
              <span className="sr-only">{searchPlaceholder}</span>
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 w-full rounded-lg border bg-background pr-3 pl-8 text-sm focus:ring-2 focus:ring-ring/40 focus:outline-none"
              />
            </label>
          )}
        </div>
      )}

      {selectable && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b bg-neutral-50 px-4 py-2 dark:bg-neutral-900">
          <span className="text-[13px] font-medium">
            {selectedIds.length} selected
          </span>
          {bulkActions?.(selectedIds, clear)}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-neutral-50 text-left text-xs font-medium text-muted-foreground dark:bg-neutral-900">
            <tr>
              {selectable && (
                <th className="w-10 px-4 py-2">
                  <Checkbox
                    aria-label="Select all"
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={(checked) =>
                      setSelected(checked ? new Set(ids) : new Set())
                    }
                  />
                </th>
              )}
              {columns.map((col) => (
                <th key={col.id} className={cn("px-3 py-2 font-medium", col.className)}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={colSpan}>{emptyState}</td>
              </tr>
            ) : (
              items.map((item) => {
                const id = getId(item);
                const href = rowHref?.(item);
                return (
                  <tr
                    key={id}
                    onClick={href ? () => router.push(href) : undefined}
                    className={cn(
                      "border-t transition-colors",
                      href && "cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900",
                      selected.has(id) && "bg-neutral-50 dark:bg-neutral-900",
                    )}
                  >
                    {selectable && (
                      <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          aria-label="Select row"
                          checked={selected.has(id)}
                          onCheckedChange={(checked) => toggle(id, checked === true)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.id} className={cn("px-3 py-2.5", col.className)}>
                        {col.cell(item)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination && (
        <div className="flex justify-center border-t bg-neutral-50 px-4 py-2 dark:bg-neutral-900">
          {pagination}
        </div>
      )}
    </div>
  );
}

export function ResourcePagination({
  label,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: {
  label?: React.ReactNode;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={!hasPrevious} onClick={onPrevious}>
        <ChevronLeft />
      </Button>
      {label && <span className="text-xs text-muted-foreground">{label}</span>}
      <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={!hasNext} onClick={onNext}>
        <ChevronRight />
      </Button>
    </div>
  );
}
