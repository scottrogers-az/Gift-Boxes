"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { ImageIcon, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { imageProps } from "@/lib/images";
import type { PickerItem } from "@/features/discounts/server/editor-data";

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-neutral-50 dark:bg-neutral-900">
      {src ? (
        <Image {...imageProps(src)} alt="" fill className="object-cover" sizes="32px" />
      ) : (
        <ImageIcon className="size-3.5 text-muted-foreground" />
      )}
    </span>
  );
}

/** Search box + browse dialog + selected list, like Shopify's product/collection pickers. */
export function ResourcePicker({
  noun,
  items,
  selected,
  onChange,
}: {
  noun: "products" | "collections";
  items: PickerItem[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<string[]>(selected);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => !q || i.title.toLowerCase().includes(q));
  }, [items, query]);

  function browse(initialQuery = "") {
    setQuery(initialQuery);
    setDraft(selected);
    setOpen(true);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <label className="relative block flex-1">
          <span className="sr-only">Search {noun}</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder={`Search ${noun}`}
            className="h-8 w-full rounded-lg border bg-background pr-3 pl-8 text-sm focus:ring-2 focus:ring-ring/40 focus:outline-none"
            onChange={(e) => e.target.value && browse(e.target.value)}
            value=""
          />
        </label>
        <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => browse()}>
          Browse
        </Button>
      </div>

      {selected.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {selected.map((id) => {
            const item = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Thumb src={item?.image ?? null} />
                <span className="min-w-0 flex-1 truncate">{item?.title ?? "Deleted item"}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${item?.title ?? id}`}
                  onClick={() => onChange(selected.filter((s) => s !== id))}
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add {noun}</DialogTitle>
          </DialogHeader>
          <label className="relative block">
            <span className="sr-only">Search {noun}</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              autoFocus
              value={query}
              placeholder={`Search ${noun}`}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-full rounded-lg border bg-background pr-3 pl-8 text-sm focus:ring-2 focus:ring-ring/40 focus:outline-none"
            />
          </label>
          <ul className="-mx-1 max-h-80 divide-y overflow-y-auto">
            {visible.length === 0 && (
              <li className="px-2 py-6 text-center text-sm text-muted-foreground">No {noun} found.</li>
            )}
            {visible.map((item) => {
              const checked = draft.includes(item.id);
              return (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-2 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-900">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) =>
                        setDraft((d) => (v === true ? [...d, item.id] : d.filter((id) => id !== item.id)))
                      }
                    />
                    <Thumb src={item.image} />
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {item.subtitle && <span className="text-xs text-muted-foreground capitalize">{item.subtitle}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <span className="mr-auto self-center text-xs text-muted-foreground">{draft.length} selected</span>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                onChange(draft);
                setOpen(false);
              }}
            >
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
