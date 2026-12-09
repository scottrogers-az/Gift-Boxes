"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { useRouter } from "next/navigation";
import { ExternalLink, GripVertical, ImageIcon, X } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminLayoutColumns, AdminPage } from "@/components/admin/admin-page";
import { SaveBar } from "@/components/admin/save-bar";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { slugify, newId } from "@/features/products/handle";
import { stripHtml } from "@/features/products/sanitize-html";
import type { ProductMedia, ProductStatus } from "@/features/products/types";
import {
  COLLECTION_SORT_OPTIONS,
  type Collection,
  type CollectionSortOrder,
} from "@/features/collections/types";
import {
  deleteCollectionAction,
  saveCollectionAction,
} from "@/features/collections/server/actions";
import { ConfirmDialog, Field, selectClass } from "@/features/products/components/form-fields";
import { MediaEditor } from "@/features/products/components/media-editor";
import { RichTextEditor } from "@/features/products/components/rich-text-editor";
import { cn } from "@/lib/utils";

export interface CollectionProductOption {
  id: string;
  title: string;
  status: ProductStatus;
  image: string | null;
}

interface Draft {
  title: string;
  handle: string;
  descriptionHtml: string;
  image: ProductMedia[];
  sortOrder: CollectionSortOrder;
  productIds: string[];
  seo: { title: string | null; description: string | null };
  published: boolean;
}

function toDraft(collection: Collection | null, memberIds: string[]): Draft {
  return {
    title: collection?.title ?? "",
    handle: collection?.handle ?? "",
    descriptionHtml: collection?.descriptionHtml ?? "",
    image: collection?.image ? [{ id: newId(), ...collection.image }] : [],
    sortOrder: collection?.sortOrder ?? "manual",
    productIds: memberIds,
    seo: collection?.seo ?? { title: null, description: null },
    published: collection ? collection.publishedAt !== null : true,
  };
}

const comparable = (d: Draft) => JSON.stringify({ ...d, image: d.image.map((m) => [m.src, m.alt]) });

interface CollectionFormProps {
  collection: Collection | null;
  reservedId: string;
  memberIds: string[];
  products: CollectionProductOption[];
  storageConfigured: boolean;
}

export function CollectionForm({
  collection,
  reservedId,
  memberIds,
  products,
  storageConfigured,
}: CollectionFormProps) {
  const router = useRouter();
  const initial = useMemo(() => toDraft(collection, memberIds), [collection, memberIds]);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [handleTouched, setHandleTouched] = useState(Boolean(collection));

  const isNew = !collection;
  const dirty = isNew || comparable(draft) !== comparable(saved);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const members = draft.productIds.map((id) => byId.get(id)).filter((p): p is CollectionProductOption => Boolean(p));
  const matches = search.trim()
    ? products
        .filter((p) => !draft.productIds.includes(p.id) && p.title.toLowerCase().includes(search.trim().toLowerCase()))
        .slice(0, 8)
    : [];

  function patch(update: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...update }));
  }

  function move(fromId: string, toId: string) {
    if (fromId === toId) return;
    const ids = [...draft.productIds];
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from === -1 || to === -1) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    patch({ productIds: ids });
  }

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveCollectionAction(
        collection?.id ?? null,
        {
          title: draft.title,
          handle: draft.handle,
          descriptionHtml: draft.descriptionHtml,
          image: draft.image[0] ? { src: draft.image[0].src, alt: draft.image[0].alt } : null,
          sortOrder: draft.sortOrder,
          productIds: draft.productIds,
          seo: draft.seo,
          published: draft.published,
        },
        reservedId,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (isNew) {
        router.replace(`/admin/collections/${result.collection.id}`);
        return;
      }
      setSaved(draft);
      router.refresh();
    });
  }

  function remove() {
    if (!collection) return;
    startTransition(async () => {
      const result = await deleteCollectionAction(collection.id);
      if (!result.ok) {
        setError(result.error);
        setDeleteOpen(false);
        return;
      }
      router.replace("/admin/collections");
    });
  }

  const handlePreview = draft.handle || slugify(draft.title) || "collection-handle";

  const main = (
    <>
      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}
      <AdminCard>
        <div className="space-y-4">
          <Field label="Title" htmlFor="collection-title">
            <Input
              id="collection-title"
              value={draft.title}
              placeholder="e.g. Summer collection, Under $100, Staff picks"
              onChange={(e) =>
                patch({ title: e.target.value, ...(handleTouched ? {} : { handle: slugify(e.target.value) }) })
              }
            />
          </Field>
          <Field label="Description" htmlFor="collection-description">
            <RichTextEditor
              id="collection-description"
              value={draft.descriptionHtml}
              onChange={(descriptionHtml) => patch({ descriptionHtml })}
            />
          </Field>
        </div>
      </AdminCard>

      <AdminCard
        title="Products"
        padded={false}
        actions={
          <select
            aria-label="Sort products"
            className={cn(selectClass, "h-7 w-44 text-xs")}
            value={draft.sortOrder}
            onChange={(e) => patch({ sortOrder: e.target.value as CollectionSortOrder })}
          >
            {COLLECTION_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>Sort: {o.label}</option>
            ))}
          </select>
        }
      >
        <div className="relative px-4 pb-3">
          <Input
            aria-label="Search products to add"
            placeholder="Search products to add"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {matches.length > 0 && (
            <ul className="absolute inset-x-4 top-full z-10 mt-1 overflow-hidden rounded-lg border bg-popover shadow-md">
              {matches.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      patch({ productIds: [...draft.productIds, p.id] });
                      setSearch("");
                    }}
                  >
                    <Thumb src={p.image} />
                    {p.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {members.length === 0 ? (
          <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">
            There are no products in this collection. Search for products to add them.
          </p>
        ) : (
          <ol className="border-t">
            {members.map((p, index) => (
              <li
                key={p.id}
                draggable={draft.sortOrder === "manual"}
                onDragStart={() => setDragId(p.id)}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) move(dragId, p.id);
                }}
                className={cn("flex items-center gap-3 border-t px-4 py-2 text-sm first:border-t-0", dragId === p.id && "opacity-50")}
              >
                {draft.sortOrder === "manual" && (
                  <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
                )}
                <span className="w-5 text-xs text-muted-foreground">{index + 1}.</span>
                <Thumb src={p.image} />
                <span className="min-w-0 flex-1 truncate font-medium">{p.title}</span>
                <StatusBadge status={p.status} />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${p.title}`}
                  onClick={() => patch({ productIds: draft.productIds.filter((id) => id !== p.id) })}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </AdminCard>

      <AdminCard title="Search engine listing">
        <div className="space-y-4">
          <div className="rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900">
            <p className="truncate text-xs text-muted-foreground">/collections/{handlePreview}</p>
            <p className="truncate text-base text-blue-700 dark:text-blue-400">
              {draft.seo.title || draft.title || "Collection title"}
            </p>
            <p className="line-clamp-2 text-[13px] text-muted-foreground">
              {draft.seo.description || stripHtml(draft.descriptionHtml).slice(0, 160) || "Add a description to see how this collection might appear in a search engine listing."}
            </p>
          </div>
          <Field label="Page title" htmlFor="collection-seo-title">
            <Input
              id="collection-seo-title"
              maxLength={70}
              value={draft.seo.title ?? ""}
              placeholder={draft.title}
              onChange={(e) => patch({ seo: { ...draft.seo, title: e.target.value || null } })}
            />
          </Field>
          <Field label="Meta description" htmlFor="collection-seo-description">
            <Textarea
              id="collection-seo-description"
              maxLength={320}
              value={draft.seo.description ?? ""}
              onChange={(e) => patch({ seo: { ...draft.seo, description: e.target.value || null } })}
            />
          </Field>
          <Field label="URL handle" htmlFor="collection-handle">
            <div className="flex items-center rounded-lg border border-input focus-within:ring-3 focus-within:ring-ring/50">
              <span className="pl-2.5 text-sm text-muted-foreground">/collections/</span>
              <input
                id="collection-handle"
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

      {collection && (
        <div>
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            Delete collection
          </Button>
        </div>
      )}
    </>
  );

  const aside = (
    <>
      <AdminCard title="Publishing">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={draft.published} onCheckedChange={(c) => patch({ published: c === true })} />
          Online Store
        </label>
        <p className="mt-2 text-xs text-muted-foreground">
          {draft.published ? "Visible on the storefront." : "Hidden from the storefront."}
        </p>
      </AdminCard>
      <AdminCard title="Image">
        <MediaEditor
          media={draft.image}
          onChange={(image) => patch({ image })}
          storageConfigured={storageConfigured}
          folder="collections"
          ownerId={collection?.id ?? reservedId}
          max={1}
        />
      </AdminCard>
    </>
  );

  return (
    <AdminPage
      title={collection ? collection.title : "Create collection"}
      backHref="/admin/collections"
      backLabel="Collections"
      secondaryActions={
        collection?.publishedAt ? (
          <Button
            variant="outline"
            size="sm"
            render={<a href={`/collections/${collection.handle}`} target="_blank" rel="noreferrer" />}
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
        message={isNew ? "Unsaved collection" : "Unsaved changes"}
        onSave={save}
        onDiscard={() => (isNew ? router.push("/admin/collections") : setDraft(saved))}
      />
      <AdminLayoutColumns main={main} aside={aside} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${collection?.title ?? "collection"}?`}
        description="Products in this collection won't be deleted."
        confirmLabel="Delete collection"
        destructive
        pending={pending}
        onConfirm={remove}
      />
    </AdminPage>
  );
}

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded border bg-neutral-50 dark:bg-neutral-900">
      {src ? <Image {...imageProps(src)} alt="" fill className="object-cover" sizes="32px" /> : <ImageIcon className="size-3.5 text-muted-foreground" />}
    </span>
  );
}
