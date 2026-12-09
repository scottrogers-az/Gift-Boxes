"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { variantImage } from "@/features/products/variants";
import type { Product, ProductVariant } from "@/features/products/types";
import { adjustInventoryAction } from "@/features/inventory/server/actions";

interface Row {
  id: string;
  product: Product;
  variant: ProductVariant;
}

/** `notice` makes the table read-only, for stock that comes from a supplier. */
export function InventoryTable({ products, notice }: { products: Product[]; notice?: string }) {
  const [query, setQuery] = useState("");
  const [available, setAvailable] = useState<Record<string, number>>({});

  const rows = useMemo<Row[]>(
    () =>
      products.flatMap((product) =>
        product.variants
          .filter((v) => v.tracked)
          .map((variant) => ({ id: `${product.id}::${variant.id}`, product, variant })),
      ),
    [products],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.product.title} ${r.variant.title} ${r.variant.sku ?? ""}`.toLowerCase().includes(q),
    );
  }, [rows, query]);

  const columns: ResourceColumn<Row>[] = [
    {
      id: "product",
      header: "Product",
      cell: ({ product, variant }) => {
        const image = variantImage(product, variant);
        return (
          <div className="flex items-center gap-3">
            <span className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-neutral-50 dark:bg-neutral-900">
              {image && <Image {...imageProps(image.src)} alt="" fill className="object-cover" sizes="40px" />}
            </span>
            <div className="min-w-0">
              <Link href={`/admin/products/${product.id}`} className="font-medium hover:underline">
                {product.title}
              </Link>
              {variant.optionValues.length > 0 && (
                <p className="text-xs text-muted-foreground">{variant.title}</p>
              )}
            </div>
          </div>
        );
      },
    },
    { id: "sku", header: "SKU", className: "hidden md:table-cell", cell: ({ variant }) => variant.sku ?? "No SKU" },
    {
      id: "available",
      header: "Available",
      className: "w-56",
      cell: (row) =>
        notice ? (
          <span className={row.variant.inventoryQuantity <= 0 ? "text-red-700 dark:text-red-400" : undefined}>
            {row.variant.inventoryQuantity}
          </span>
        ) : (
          <QuantityEditor
            row={row}
            value={available[row.id] ?? row.variant.inventoryQuantity}
            onSaved={(value) => setAvailable((prev) => ({ ...prev, [row.id]: value }))}
          />
        ),
    },
  ];

  return (
    <AdminPage title="Inventory" width="full" backHref="/admin/products" backLabel="Products">
      {notice && (
        <p className="rounded-lg bg-neutral-100 px-4 py-2 text-sm text-muted-foreground dark:bg-neutral-900">{notice}</p>
      )}
      <ResourceList
        items={visible}
        columns={columns}
        getId={(r) => r.id}
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search by product, variant or SKU"
        emptyState={
          <EmptyState
            heading={rows.length === 0 ? "No tracked inventory yet" : "No variants found"}
            description={
              rows.length === 0
                ? "Turn on Track quantity for a product to manage its stock here."
                : "Try a different search."
            }
          />
        }
      />
    </AdminPage>
  );
}

function QuantityEditor({
  row,
  value,
  onSaved,
}: {
  row: Row;
  value: number;
  onSaved: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(change: { delta: number } | { set: number }) {
    setSaving(true);
    setError("");
    const result = await adjustInventoryAction(row.product.id, row.variant.id, change);
    setSaving(false);
    if (result.ok) {
      onSaved(result.available);
      setText(String(result.available));
    } else {
      setError(result.error);
      setText(String(value));
    }
  }

  const parsed = Number(text);
  const changed = text.trim() !== "" && Number.isFinite(parsed) && Math.round(parsed) !== value;

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" aria-label="Decrease" disabled={saving} onClick={() => submit({ delta: -1 })}>
          <Minus />
        </Button>
        <Input
          aria-label={`Available for ${row.product.title} ${row.variant.title}`}
          type="number"
          value={text}
          disabled={saving}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && changed) submit({ set: Math.round(parsed) });
          }}
          className="h-7 w-20 text-center"
        />
        <Button variant="outline" size="icon-sm" aria-label="Increase" disabled={saving} onClick={() => submit({ delta: 1 })}>
          <Plus />
        </Button>
        {changed && (
          <Button size="sm" disabled={saving} onClick={() => submit({ set: Math.round(parsed) })}>
            Save
          </Button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
