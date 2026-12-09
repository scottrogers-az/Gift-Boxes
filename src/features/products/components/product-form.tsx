"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminLayoutColumns, AdminPage } from "@/components/admin/admin-page";
import { SaveBar } from "@/components/admin/save-bar";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/features/products/handle";
import { stripHtml } from "@/features/products/sanitize-html";
import { blankVariant, totalInventory } from "@/features/products/variants";
import {
  PRODUCT_STATUSES,
  WEIGHT_UNITS,
  type Product,
  type ProductInput,
  type ProductStatus,
  type ProductVariant,
  type WeightUnit,
} from "@/features/products/types";
import {
  deleteProductsAction,
  saveProductAction,
} from "@/features/products/server/actions";
import type { Collection } from "@/features/collections/types";
import { MoneyInput } from "@/components/admin/money-input";
import { ConfirmDialog, Field, TagInput, selectClass } from "./form-fields";
import { MediaEditor } from "./media-editor";
import { RichTextEditor } from "./rich-text-editor";
import { VariantsEditor } from "./variants-editor";

const STATUS_LABELS: Record<ProductStatus, string> = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
};

export function emptyProductInput(): ProductInput {
  return {
    handle: "",
    title: "",
    descriptionHtml: "",
    status: "active",
    vendor: null,
    productType: null,
    tags: [],
    options: [],
    variants: [blankVariant()],
    media: [],
    collectionIds: [],
    seo: { title: null, description: null },
  };
}

function toInput(product: Product): ProductInput {
  return {
    handle: product.handle,
    title: product.title,
    descriptionHtml: product.descriptionHtml,
    status: product.status,
    vendor: product.vendor,
    productType: product.productType,
    tags: product.tags,
    options: product.options,
    variants: product.variants,
    media: product.media,
    collectionIds: product.collectionIds,
    seo: product.seo,
  };
}

interface ProductFormProps {
  product: Product | null;
  /** Id reserved for a new product so uploads land in its Storage folder. */
  reservedId: string;
  collections: Pick<Collection, "id" | "title">[];
  storageConfigured: boolean;
  suggestions: { vendors: string[]; productTypes: string[]; tags: string[] };
  /** Set when the product mirrors a supplier, which locks its options, variants, SKUs and stock. */
  supplierName?: string | null;
}

export function ProductForm({
  product,
  reservedId,
  collections,
  storageConfigured,
  suggestions,
  supplierName = null,
}: ProductFormProps) {
  const locked = supplierName !== null;
  const router = useRouter();
  const initial = useMemo(() => (product ? toInput(product) : emptyProductInput()), [product]);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [handleTouched, setHandleTouched] = useState(Boolean(product));

  const isNew = !product;
  const dirty = isNew || JSON.stringify(draft) !== JSON.stringify(saved);
  const productId = product?.id ?? reservedId;
  const single = draft.options.length === 0;
  const first = draft.variants[0];

  function patch(update: Partial<ProductInput>) {
    setDraft((d) => ({ ...d, ...update }));
  }

  function patchAllVariants(update: Partial<ProductVariant>) {
    setDraft((d) => ({ ...d, variants: d.variants.map((v) => ({ ...v, ...update })) }));
  }

  function patchFirstVariant(update: Partial<ProductVariant>) {
    setDraft((d) => ({
      ...d,
      variants: d.variants.map((v, i) => (i === 0 ? { ...v, ...update } : v)),
    }));
  }

  function save() {
    setError("");
    startTransition(async () => {
      const stockBaseline = Object.fromEntries(saved.variants.map((v) => [v.id, v.inventoryQuantity]));
      const result = await saveProductAction(product?.id ?? null, draft, reservedId, stockBaseline, saved.collectionIds);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (isNew) {
        router.replace(`/admin/products/${result.product.id}`);
        return;
      }
      const next = toInput(result.product);
      setSaved(next);
      setDraft(next);
      router.refresh();
    });
  }

  function remove() {
    if (!product) return;
    startTransition(async () => {
      const result = await deleteProductsAction([product.id]);
      if (!result.ok) {
        setError(result.error);
        setDeleteOpen(false);
        return;
      }
      router.replace("/admin/products");
    });
  }

  const handlePreview = draft.handle || slugify(draft.title) || "product-handle";
  const seoTitle = draft.seo.title || draft.title || "Product title";
  const seoDescription =
    draft.seo.description || stripHtml(draft.descriptionHtml).slice(0, 160) || "Add a description to see how this product might appear in a search engine listing.";

  const main = (
    <>
      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <AdminCard>
        <div className="space-y-4">
          <Field label="Title" htmlFor="product-title">
            <Input
              id="product-title"
              value={draft.title}
              placeholder="Short sleeve t-shirt"
              onChange={(e) =>
                patch({
                  title: e.target.value,
                  ...(handleTouched ? {} : { handle: slugify(e.target.value) }),
                })
              }
            />
          </Field>
          <Field label="Description" htmlFor="product-description">
            <RichTextEditor
              id="product-description"
              value={draft.descriptionHtml}
              onChange={(descriptionHtml) => patch({ descriptionHtml })}
            />
          </Field>
        </div>
      </AdminCard>

      <AdminCard title="Media">
        <MediaEditor
          media={draft.media}
          onChange={(media) =>
            setDraft((d) => {
              const ids = new Set(media.map((m) => m.id));
              return {
                ...d,
                media,
                variants: d.variants.map((v) => (v.imageId && !ids.has(v.imageId) ? { ...v, imageId: null } : v)),
              };
            })
          }
          storageConfigured={storageConfigured}
          folder="products"
          ownerId={productId}
        />
      </AdminCard>

      {single && first && (
        <>
          <AdminCard title="Pricing">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price" htmlFor="product-price">
                <MoneyInput
                  id="product-price"
                  value={first.price}
                  onChange={(price) => patchFirstVariant({ price: price ?? 0 })}
                />
              </Field>
              <Field label="Compare-at price" htmlFor="product-compare-at" help="Shown crossed out to mark a sale.">
                <MoneyInput
                  id="product-compare-at"
                  value={first.compareAtPrice}
                  placeholder=""
                  onChange={(compareAtPrice) => patchFirstVariant({ compareAtPrice })}
                />
              </Field>
            </div>
          </AdminCard>

          <fieldset disabled={locked} className="contents">
          <AdminCard title="Inventory">
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={first.tracked} onCheckedChange={(c) => patchFirstVariant({ tracked: c === true })} />
                Track quantity
              </label>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Quantity" htmlFor="product-qty">
                  <Input
                    id="product-qty"
                    type="number"
                    value={first.inventoryQuantity}
                    disabled={!first.tracked}
                    onChange={(e) => patchFirstVariant({ inventoryQuantity: Math.round(Number(e.target.value) || 0) })}
                  />
                </Field>
                <Field label="SKU (Stock Keeping Unit)" htmlFor="product-sku">
                  <Input id="product-sku" value={first.sku ?? ""} onChange={(e) => patchFirstVariant({ sku: e.target.value || null })} />
                </Field>
                <Field label="Barcode (ISBN, UPC, GTIN, etc.)" htmlFor="product-barcode">
                  <Input id="product-barcode" value={first.barcode ?? ""} onChange={(e) => patchFirstVariant({ barcode: e.target.value || null })} />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={first.inventoryPolicy === "continue"}
                  disabled={!first.tracked}
                  onCheckedChange={(c) => patchFirstVariant({ inventoryPolicy: c === true ? "continue" : "deny" })}
                />
                Continue selling when out of stock
              </label>
            </div>
          </AdminCard>
          </fieldset>
        </>
      )}

      {!single && (
        <fieldset disabled={locked} className="contents">
        <AdminCard title="Inventory and shipping" description="Applies to every variant.">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={draft.variants.every((v) => v.tracked)}
                onCheckedChange={(c) => patchAllVariants({ tracked: c === true })}
              />
              Track quantity
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={draft.variants.every((v) => v.inventoryPolicy === "continue")}
                onCheckedChange={(c) => patchAllVariants({ inventoryPolicy: c === true ? "continue" : "deny" })}
              />
              Continue selling when out of stock
            </label>
          </div>
        </AdminCard>
        </fieldset>
      )}

      <fieldset disabled={locked} className="contents">
      <AdminCard title="Shipping">
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={draft.variants.every((v) => v.requiresShipping)}
              onCheckedChange={(c) => patchAllVariants({ requiresShipping: c === true })}
            />
            This is a physical product
          </label>
          {draft.variants.every((v) => v.requiresShipping) && first && (
            <div className="flex max-w-xs items-end gap-2">
              <Field label="Weight" htmlFor="product-weight" className="flex-1">
                <Input
                  id="product-weight"
                  type="number"
                  min={0}
                  step="0.01"
                  value={first.weight ?? ""}
                  onChange={(e) =>
                    patchAllVariants({ weight: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })
                  }
                />
              </Field>
              <select
                aria-label="Weight unit"
                className={`${selectClass} w-20`}
                value={first.weightUnit}
                onChange={(e) => patchAllVariants({ weightUnit: e.target.value as WeightUnit })}
              >
                {WEIGHT_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </AdminCard>
      </fieldset>

      <VariantsEditor
        options={draft.options}
        variants={draft.variants}
        media={draft.media}
        onChange={(options, variants) => patch({ options, variants })}
        lockedBy={supplierName}
      />

      <AdminCard title="Search engine listing">
        <div className="space-y-4">
          <div className="rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900">
            <p className="truncate text-xs text-muted-foreground">/products/{handlePreview}</p>
            <p className="truncate text-base text-blue-700 dark:text-blue-400">{seoTitle}</p>
            <p className="line-clamp-2 text-[13px] text-muted-foreground">{seoDescription}</p>
          </div>
          <Field label="Page title" htmlFor="seo-title" help={`${(draft.seo.title ?? "").length} of 70 characters used`}>
            <Input
              id="seo-title"
              maxLength={70}
              value={draft.seo.title ?? ""}
              placeholder={draft.title}
              onChange={(e) => patch({ seo: { ...draft.seo, title: e.target.value || null } })}
            />
          </Field>
          <Field label="Meta description" htmlFor="seo-description" help={`${(draft.seo.description ?? "").length} of 320 characters used`}>
            <Textarea
              id="seo-description"
              maxLength={320}
              value={draft.seo.description ?? ""}
              onChange={(e) => patch({ seo: { ...draft.seo, description: e.target.value || null } })}
            />
          </Field>
          <Field label="URL handle" htmlFor="seo-handle">
            <div className="flex items-center rounded-lg border border-input focus-within:ring-3 focus-within:ring-ring/50">
              <span className="pl-2.5 text-sm text-muted-foreground">/products/</span>
              <input
                id="seo-handle"
                value={draft.handle}
                onChange={(e) => {
                  setHandleTouched(true);
                  patch({ handle: e.target.value.toLowerCase().replace(/\s+/g, "-") });
                }}
                onBlur={() => patch({ handle: slugify(draft.handle) })}
                className="h-8 min-w-0 flex-1 bg-transparent pr-2.5 text-sm outline-none"
              />
            </div>
          </Field>
        </div>
      </AdminCard>

      {product && (
        <div className="flex justify-start">
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            Delete product
          </Button>
        </div>
      )}
    </>
  );

  const aside = (
    <>
      <AdminCard title="Status">
        <select
          aria-label="Status"
          className={selectClass}
          value={draft.status}
          onChange={(e) => patch({ status: e.target.value as ProductStatus })}
        >
          {PRODUCT_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
      </AdminCard>

      <AdminCard title="Product organization">
        <div className="space-y-4">
          <Field label="Type" htmlFor="product-type">
            <Input
              id="product-type"
              list="product-type-options"
              value={draft.productType ?? ""}
              onChange={(e) => patch({ productType: e.target.value || null })}
            />
            <datalist id="product-type-options">
              {suggestions.productTypes.map((t) => <option key={t} value={t} />)}
            </datalist>
          </Field>
          <Field label="Vendor" htmlFor="product-vendor">
            <Input
              id="product-vendor"
              list="product-vendor-options"
              value={draft.vendor ?? ""}
              onChange={(e) => patch({ vendor: e.target.value || null })}
            />
            <datalist id="product-vendor-options">
              {suggestions.vendors.map((v) => <option key={v} value={v} />)}
            </datalist>
          </Field>
          <Field label="Collections">
            {collections.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No collections yet. <Link href="/admin/collections/new" className="underline">Create one</Link>
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2">
                {collections.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={draft.collectionIds.includes(c.id)}
                      onCheckedChange={(checked) =>
                        patch({
                          collectionIds: checked
                            ? [...draft.collectionIds, c.id]
                            : draft.collectionIds.filter((id) => id !== c.id),
                        })
                      }
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            )}
          </Field>
          <Field label="Tags" htmlFor="product-tags">
            <TagInput
              id="product-tags"
              value={draft.tags}
              suggestions={suggestions.tags}
              onChange={(tags) => patch({ tags })}
            />
          </Field>
        </div>
      </AdminCard>
    </>
  );

  return (
    <AdminPage
      title={isNew ? "Add product" : product.title}
      titleMetadata={product && <StatusBadge status={product.status} />}
      subtitle={product ? `${totalInventory(product)} in stock` : undefined}
      backHref="/admin/products"
      backLabel="Products"
      secondaryActions={
        product?.status === "active" ? (
          <Button
            variant="outline"
            size="sm"
            render={<a href={`/products/${product.handle}`} target="_blank" rel="noreferrer" />}
            nativeButton={false}
          >
            <ExternalLink />
            View
          </Button>
        ) : undefined
      }
    >
      <SaveBar
        dirty={dirty}
        saving={pending}
        message={isNew ? "Unsaved product" : "Unsaved changes"}
        onSave={save}
        onDiscard={() => (isNew ? router.push("/admin/products") : setDraft(saved))}
      />
      <AdminLayoutColumns main={main} aside={aside} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${product?.title ?? "product"}?`}
        description="This can't be undone."
        confirmLabel="Delete product"
        destructive
        pending={pending}
        onConfirm={remove}
      />
    </AdminPage>
  );
}
