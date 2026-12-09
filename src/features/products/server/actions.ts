"use server";

import { revalidateTag } from "next/cache";
import { emitEvent } from "@/lib/events/emit";
import { requirePermission } from "@/features/staff/server/access";
import { normalizeProductInput } from "@/features/products/normalize";
import { productsToShopifyCsv } from "@/features/products/csv";
import { PRODUCT_STATUSES, type Product, type ProductStatus } from "@/features/products/types";
import type { ActionResult } from "@/features/products/action-result";
import { variantKey } from "@/features/products/variants";
import { recordProductInventoryEdits } from "@/features/inventory/server/adjust";
import { queueBackInStockAlerts } from "@/features/not-plugins/server/back-in-stock";
import { listAllCollections } from "@/features/collections/server/repo";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { deleteStorageFolder } from "@/lib/storage/server";
import { ModelChangedError, getFulfillmentModel } from "@/features/fulfillment/server/settings";
import {
  fitsModel,
  lockSupplierFields,
  misfitError,
  ownOnlyError,
  requireOwnInventory,
  withoutSupplierLinks,
} from "@/features/fulfillment/server/gates";
import {
  deleteProducts,
  findExistingHandles,
  findProductIdByHandle,
  getProduct,
  getProductsByIds,
  listAllProducts,
  newProductId,
  saveProduct,
  setProductsStatus,
  type StockBaseline,
} from "./repo";
import { seedSampleStore } from "./seed";
import { COLLECTIONS_TAG, PRODUCTS_TAG } from "./storefront";

const MAX_BULK = 250;
const FIRESTORE_ID = /^[A-Za-z0-9]{20}$/;

function cleanIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return Array.from(new Set(ids.filter((id): id is string => typeof id === "string" && /^[\w-]{1,128}$/.test(id)))).slice(0, MAX_BULK);
}

function cleanBaseline(input: unknown): StockBaseline {
  const baseline: StockBaseline = {};
  if (!input || typeof input !== "object") return baseline;
  for (const [variantId, qty] of Object.entries(input).slice(0, 500)) {
    if (typeof qty === "number" && Number.isFinite(qty)) baseline[variantId] = Math.round(qty);
  }
  return baseline;
}

async function knownCollectionIds(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const existing = new Set((await listAllCollections()).map((c) => c.id));
  return ids.filter((id) => existing.has(id));
}

/**
 * Creates (id null) or updates a product. New products may pass the id the editor
 * reserved, so media uploaded before the first save lands under the right folder.
 * `stockBaseline` and `collectionBaseline` hold the quantities and collections the editor
 * loaded; only edits relative to them apply.
 */
export async function saveProductAction(
  id: string | null,
  input: unknown,
  reservedId?: string,
  stockBaseline?: unknown,
  collectionBaseline?: unknown,
): Promise<ActionResult<{ product: Product }>> {
  const access = await requirePermission("products");
  const normalized = normalizeProductInput(input);
  if (!normalized.ok) return normalized;
  const model = await getFulfillmentModel();
  let draft = withoutSupplierLinks(normalized.value);

  let productId = id;
  let existing: Product | null = null;
  if (productId) {
    existing = await getProduct(productId);
    if (!existing) return { ok: false, error: "Product not found." };
  } else if (model !== "own") {
    return { ok: false, error: ownOnlyError(model) };
  } else if (reservedId && FIRESTORE_ID.test(reservedId) && !(await getProduct(reservedId))) {
    productId = reservedId;
  } else {
    productId = newProductId();
  }

  if (existing && model !== "own" && fitsModel(existing.variants, model)) {
    const locked = lockSupplierFields(draft, existing, model);
    if (!locked.ok) return locked;
    draft = locked.value;
  }
  if (draft.status !== "archived" && !fitsModel(existing?.variants ?? draft.variants, model)) {
    return { ok: false, error: misfitError(model) };
  }

  const value = {
    ...draft,
    collectionIds: await knownCollectionIds(draft.collectionIds),
  };
  try {
    const { product, previous } = await saveProduct(
      productId,
      value,
      model === "own" ? cleanBaseline(stockBaseline) : {},
      collectionBaseline === undefined ? undefined : cleanIds(collectionBaseline),
      model,
    );
    await recordProductInventoryEdits(previous, product, access.uid);
    // Stock increases are queued by recordProductInventoryEdits; this covers the rest (tracking, policy).
    const before = new Map(previous?.variants.map((v) => [v.id, v.inventoryQuantity]) ?? []);
    if (!product.variants.some((v) => v.inventoryQuantity > (before.get(v.id) ?? 0))) queueBackInStockAlerts([productId]);
    await emitEvent("product.updated", { productId, action: previous ? "updated" : "created" });
    revalidateTag(PRODUCTS_TAG);
    return { ok: true, product };
  } catch (err) {
    if (err instanceof ModelChangedError) return { ok: false, error: err.message };
    console.error("Product save failed", err);
    return { ok: false, error: "Couldn't save the product. Try again." };
  }
}

export async function deleteProductsAction(ids: unknown): Promise<ActionResult<{ deleted: number }>> {
  await requirePermission("products");
  const clean = cleanIds(ids);
  if (clean.length === 0) return { ok: false, error: "No products selected." };
  await deleteProducts(clean);
  await Promise.all(clean.map((productId) => deleteStorageFolder(`products/${productId}/`)));
  await Promise.all(clean.map((productId) => emitEvent("product.updated", { productId, action: "deleted" })));
  revalidateTag(PRODUCTS_TAG);
  return { ok: true, deleted: clean.length };
}

export async function setProductsStatusAction(
  ids: unknown,
  status: unknown,
): Promise<ActionResult<{ updated: number }>> {
  await requirePermission("products");
  const clean = cleanIds(ids);
  if (!PRODUCT_STATUSES.includes(status as ProductStatus)) return { ok: false, error: "Unknown status." };
  if (clean.length === 0) return { ok: false, error: "No products selected." };
  let allowed = clean;
  const model = status === "archived" ? undefined : await getFulfillmentModel();
  if (model) {
    const misfits = new Set(
      (await getProductsByIds(clean)).filter((p) => !fitsModel(p.variants, model)).map((p) => p.id),
    );
    allowed = clean.filter((id) => !misfits.has(id));
    if (allowed.length === 0) return { ok: false, error: misfitError(model) };
  }
  let updated: string[];
  try {
    updated = await setProductsStatus(allowed, status as ProductStatus, model);
  } catch (err) {
    if (err instanceof ModelChangedError) return { ok: false, error: err.message };
    throw err;
  }
  if (status === "active") queueBackInStockAlerts(updated);
  await Promise.all(updated.map((productId) => emitEvent("product.updated", { productId, action: "status", status })));
  revalidateTag(PRODUCTS_TAG);
  return { ok: true, updated: updated.length };
}

export async function addSampleProductsAction(): Promise<
  ActionResult<{ productsCreated: number; collectionsCreated: number }>
> {
  await requirePermission("products");
  const gate = await requireOwnInventory();
  if (!gate.ok) return gate;
  try {
    const result = await seedSampleStore();
    revalidateTag(PRODUCTS_TAG);
    revalidateTag(COLLECTIONS_TAG);
    return { ok: true, ...result };
  } catch (err) {
    console.error("Sample store seed failed", err);
    return { ok: false, error: "Couldn't add the sample products. Try again." };
  }
}

function absoluteUrl(src: string): string {
  if (!src.startsWith("/")) return src;
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${src}`;
}

export async function exportProductsCsvAction(ids?: unknown): Promise<ActionResult<{ csv: string; count: number }>> {
  await requirePermission("products");
  const only = ids === undefined ? null : new Set(cleanIds(ids));
  const products = (await listAllProducts())
    .filter((p) => !only || only.has(p.id))
    .map((p) => ({ ...p, media: p.media.map((m) => ({ ...m, src: absoluteUrl(m.src) })) }));
  const { currencyCode } = await getStoreSettings();
  return { ok: true, csv: productsToShopifyCsv(products, currencyCode), count: products.length };
}

export async function findExistingHandlesAction(handles: unknown): Promise<ActionResult<{ existing: string[] }>> {
  await requirePermission("products");
  if (!Array.isArray(handles)) return { ok: true, existing: [] };
  const list = handles.filter((h): h is string => typeof h === "string").slice(0, 5000);
  return { ok: true, existing: await findExistingHandles(list) };
}

/** Upserts a batch of CSV products by handle; the client sends large files in chunks. */
export async function importProductsAction(
  items: unknown,
  overwrite: boolean,
): Promise<ActionResult<{ created: number; updated: number; skipped: number; errors: string[] }>> {
  const access = await requirePermission("products");
  const gate = await requireOwnInventory();
  if (!gate.ok) return gate;
  if (!Array.isArray(items)) return { ok: false, error: "Nothing to import." };
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const item of items.slice(0, 50)) {
    const normalized = normalizeProductInput(item);
    if (!normalized.ok) {
      errors.push(normalized.error);
      continue;
    }
    const existingId = await findProductIdByHandle(normalized.value.handle);
    if (existingId && !overwrite) {
      skipped++;
      continue;
    }
    try {
      const existing = existingId ? await getProduct(existingId) : null;
      if (existing && !fitsModel(existing.variants, "own")) {
        errors.push(`"${normalized.value.handle}" matches a product imported from a supplier.`);
        continue;
      }
      // Keep variant ids stable across re-imports so carts and the inventory log still match.
      const existingVariantIds = new Map(existing?.variants.map((v) => [variantKey(v.optionValues), v.id]) ?? []);
      const clean = withoutSupplierLinks(normalized.value);
      const value = {
        ...clean,
        variants: clean.variants.map((v) => ({
          ...v,
          id: existingVariantIds.get(variantKey(v.optionValues)) ?? v.id,
        })),
        collectionIds: existing?.collectionIds ?? [],
      };
      const { product, previous } = await saveProduct(existingId ?? newProductId(), value, undefined, undefined, "own");
      await recordProductInventoryEdits(previous, product, access.uid);
      await emitEvent("product.updated", { productId: product.id, action: previous ? "updated" : "created", source: "csv" });
      if (previous) updated++;
      else created++;
    } catch (err) {
      console.error("CSV product import failed", err);
      errors.push(`Couldn't import "${normalized.value.handle}".`);
    }
  }

  revalidateTag(PRODUCTS_TAG);
  return { ok: true, created, updated, skipped, errors };
}
