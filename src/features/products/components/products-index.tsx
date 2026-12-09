"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageIcon } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { featuredImage, totalInventory } from "@/features/products/variants";
import type { Product, ProductStatus } from "@/features/products/types";
import {
  addSampleProductsAction,
  deleteProductsAction,
  exportProductsCsvAction,
  setProductsStatusAction,
} from "@/features/products/server/actions";
import { ConfirmDialog } from "./form-fields";
import { ImportCsvDialog } from "./import-csv-dialog";
import { SupplierImportDialog } from "@/features/fulfillment/components/supplier-import-dialog";
import { FULFILLMENT_MODEL_INFO, type FulfillmentModel } from "@/features/fulfillment/types";

const TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "draft", label: "Draft" },
  { id: "archived", label: "Archived" },
];

function inventorySummary(product: Product): React.ReactNode {
  const tracked = product.variants.filter((v) => v.tracked);
  if (tracked.length === 0) return <span className="text-muted-foreground">Inventory not tracked</span>;
  const total = totalInventory(product);
  const text =
    product.variants.length > 1
      ? `${total} in stock for ${product.variants.length} variants`
      : `${total} in stock`;
  return <span className={total <= 0 ? "text-red-700 dark:text-red-400" : undefined}>{text}</span>;
}

function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ProductsIndex({ products, model = "own" }: { products: Product[]; model?: FulfillmentModel }) {
  const supplier = model === "own" ? null : model;
  const [supplierOpen, setSupplierOpen] = useState(false);
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<{ ids: string[]; clear: () => void } | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (tab === "all" || p.status === tab) &&
        (!q ||
          `${p.title} ${p.vendor ?? ""} ${p.productType ?? ""} ${p.tags.join(" ")} ${p.variants.map((v) => v.sku ?? "").join(" ")}`
            .toLowerCase()
            .includes(q)),
    );
  }, [products, tab, query]);

  function run(task: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      if (result.ok) {
        setMessage({ tone: "ok", text: success });
        after?.();
        router.refresh();
      } else {
        setMessage({ tone: "error", text: result.error ?? "Something went wrong." });
      }
    });
  }

  function exportCsv(ids?: string[]) {
    setMessage(null);
    startTransition(async () => {
      const result = await exportProductsCsvAction(ids);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      downloadCsv(result.csv, `products_export_${new Date().toISOString().slice(0, 10)}.csv`);
    });
  }

  function addSamples() {
    run(addSampleProductsAction, "Sample products added.");
  }

  const columns: ResourceColumn<Product>[] = [
    {
      id: "image",
      header: <span className="sr-only">Image</span>,
      className: "w-12",
      cell: (p) => {
        const image = featuredImage(p);
        return (
          <span className="relative flex size-10 items-center justify-center overflow-hidden rounded-md border bg-neutral-50 dark:bg-neutral-900">
            {image ? (
              <Image {...imageProps(image.src)} alt="" fill className="object-cover" sizes="40px" />
            ) : (
              <ImageIcon className="size-4 text-muted-foreground" />
            )}
          </span>
        );
      },
    },
    { id: "title", header: "Product", cell: (p) => <span className="font-medium">{p.title}</span> },
    { id: "status", header: "Status", cell: (p) => <StatusBadge status={p.status} /> },
    { id: "inventory", header: "Inventory", cell: inventorySummary },
    { id: "type", header: "Type", className: "hidden md:table-cell", cell: (p) => p.productType ?? "" },
    { id: "vendor", header: "Vendor", className: "hidden lg:table-cell", cell: (p) => p.vendor ?? "" },
  ];

  const setStatus = (ids: string[], status: ProductStatus, clear: () => void) =>
    run(() => setProductsStatusAction(ids, status), `Updated ${ids.length} product${ids.length === 1 ? "" : "s"}.`, clear);

  return (
    <AdminPage
      title="Products"
      width="full"
      secondaryActions={
        <>
          <Button variant="outline" size="sm" onClick={() => exportCsv()} disabled={pending || products.length === 0}>
            Export
          </Button>
          {!supplier && (
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              Import
            </Button>
          )}
        </>
      }
      primaryAction={
        supplier ? (
          <Button size="sm" onClick={() => setSupplierOpen(true)}>
            Import from {FULFILLMENT_MODEL_INFO[supplier].supplier}
          </Button>
        ) : (
          <Button size="sm" render={<Link href="/admin/products/new" />} nativeButton={false}>
            Add product
          </Button>
        )
      }
    >
      {message && (
        <p
          role="status"
          className={
            message.tone === "ok"
              ? "rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
              : "rounded-lg bg-destructive/10 px-4 py-2 text-sm text-destructive"
          }
        >
          {message.text}
        </p>
      )}

      {products.length === 0 && supplier ? (
        <AdminCard padded={false}>
          <EmptyState
            heading="Import your products"
            description={`This store's products come from ${FULFILLMENT_MODEL_INFO[supplier].supplier}. Import them as drafts, check the prices, then set them active.`}
            action={
              <Button onClick={() => setSupplierOpen(true)}>Import from {FULFILLMENT_MODEL_INFO[supplier].supplier}</Button>
            }
          />
        </AdminCard>
      ) : products.length === 0 ? (
        <AdminCard padded={false}>
          <EmptyState
            heading="Add your products"
            description="Start by stocking your store with products your customers will love, or add the sample Bottle Store catalogue to see how everything fits together."
            secondaryAction={
              <Button variant="outline" onClick={addSamples} disabled={pending}>
                {pending ? "Adding…" : "Add sample products"}
              </Button>
            }
            action={
              <Button render={<Link href="/admin/products/new" />} nativeButton={false}>
                Add product
              </Button>
            }
            footer={
              <button type="button" className="underline" onClick={() => setImportOpen(true)}>
                Import products from a Shopify CSV
              </button>
            }
          />
        </AdminCard>
      ) : (
        <ResourceList
          items={visible}
          columns={columns}
          getId={(p) => p.id}
          rowHref={(p) => `/admin/products/${p.id}`}
          tabs={TABS}
          activeTab={tab}
          onTabChange={setTab}
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search products"
          selectable
          bulkActions={(ids, clear) => (
            <div className="flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" disabled={pending} onClick={() => setStatus(ids, "active", clear)}>
                Set as active
              </Button>
              <Button size="xs" variant="outline" disabled={pending} onClick={() => setStatus(ids, "draft", clear)}>
                Set as draft
              </Button>
              <Button size="xs" variant="outline" disabled={pending} onClick={() => setStatus(ids, "archived", clear)}>
                Archive
              </Button>
              <Button size="xs" variant="outline" disabled={pending} onClick={() => exportCsv(ids)}>
                Export
              </Button>
              <Button size="xs" variant="destructive" disabled={pending} onClick={() => setToDelete({ ids, clear })}>
                Delete
              </Button>
            </div>
          )}
          emptyState={
            <EmptyState heading="No products found" description="Try changing the filters or search term." />
          }
        />
      )}

      <ImportCsvDialog open={importOpen} onOpenChange={setImportOpen} onImported={() => router.refresh()} />
      {supplier && <SupplierImportDialog provider={supplier} open={supplierOpen} onOpenChange={setSupplierOpen} />}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete?.ids.length ?? 0} product${toDelete?.ids.length === 1 ? "" : "s"}?`}
        description="This can't be undone."
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={() => {
          if (!toDelete) return;
          const { ids, clear } = toDelete;
          run(() => deleteProductsAction(ids), `Deleted ${ids.length} product${ids.length === 1 ? "" : "s"}.`, () => {
            clear();
            setToDelete(null);
          });
        }}
      />
    </AdminPage>
  );
}
