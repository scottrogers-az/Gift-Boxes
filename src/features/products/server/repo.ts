import "server-only";

import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { uniqueHandle } from "@/features/products/handle";
import { normalizeProductInput } from "@/features/products/normalize";
import type {
  Product,
  ProductInput,
  ProductStatus,
  ProductVariant,
} from "@/features/products/types";
import { assertModelInTransaction } from "@/features/fulfillment/server/settings";
import type { FulfillmentModel } from "@/features/fulfillment/types";

export const PRODUCTS = "products";

export function productsCol() {
  return getAdminDb().collection(PRODUCTS);
}

function isoOr(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  const date = (value as { toDate?: () => Date } | null)?.toDate?.();
  return date ? date.toISOString() : fallback;
}

/** Coerces a stored document into the current Product shape; null if unusable. */
export function productFromDoc(snap: DocumentSnapshot): Product | null {
  const data = snap.data();
  if (!data) return null;
  const normalized = normalizeProductInput({
    ...data,
    title: data.title ?? data.name,
  });
  if (!normalized.ok) return null;
  const now = new Date().toISOString();
  return {
    id: snap.id,
    ...normalized.value,
    handle: typeof data.handle === "string" && data.handle ? data.handle : normalized.value.handle,
    createdAt: isoOr(data.createdAt, now),
    updatedAt: isoOr(data.updatedAt, now),
  };
}

export async function getProduct(id: string): Promise<Product | null> {
  if (!id || id.includes("/")) return null;
  return productFromDoc(await productsCol().doc(id).get());
}

export async function listAllProducts(): Promise<Product[]> {
  const snap = await productsCol().get();
  return snap.docs
    .map(productFromDoc)
    .filter((p): p is Product => p !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const unique = Array.from(new Set(ids)).filter((id) => id && !id.includes("/"));
  if (unique.length === 0) return [];
  const snaps = await getAdminDb().getAll(...unique.map((id) => productsCol().doc(id)));
  return snaps.map(productFromDoc).filter((p): p is Product => p !== null);
}

export async function findProductIdByHandle(handle: string): Promise<string | null> {
  const snap = await productsCol().where("handle", "==", handle).limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

export async function findExistingHandles(handles: string[]): Promise<string[]> {
  const unique = Array.from(new Set(handles.filter(Boolean)));
  const found: string[] = [];
  for (let i = 0; i < unique.length; i += 30) {
    const snap = await productsCol().where("handle", "in", unique.slice(i, i + 30)).get();
    for (const doc of snap.docs) found.push(doc.get("handle"));
  }
  return found;
}

export function newProductId(): string {
  return productsCol().doc().id;
}

/** Variant id → the quantity the editor loaded. */
export type StockBaseline = Record<string, number>;

export function mergeCollectionIds(stored: string[], loaded: string[], edited: string[]): string[] {
  const added = edited.filter((id) => !loaded.includes(id));
  const removed = new Set(loaded.filter((id) => !edited.includes(id)));
  return Array.from(new Set([...stored.filter((id) => !removed.has(id)), ...added]));
}

/**
 * Writes a product in one transaction (handle check + stock merge). With a baseline, a
 * variant's stock only moves by what the editor changed, so sales recorded since the
 * form loaded aren't overwritten. Without one (CSV import), quantities are set as given.
 * `collectionBaseline` does the same for collection membership, which the collection
 * editor also changes.
 */
export async function saveProduct(
  id: string,
  input: ProductInput,
  stockBaseline?: StockBaseline,
  collectionBaseline?: string[],
  /** Aborts with ModelChangedError if the store's fulfilment model isn't this when the write commits. */
  expectedModel?: FulfillmentModel,
): Promise<{ product: Product; previous: Product | null }> {
  const ref = productsCol().doc(id);
  return getAdminDb().runTransaction(async (tx) => {
    if (expectedModel) await assertModelInTransaction(tx, expectedModel);
    const previous = productFromDoc(await tx.get(ref));
    const handle = await uniqueHandle(input.handle || input.title, async (h) => {
      const snap = await tx.get(productsCol().where("handle", "==", h).limit(2));
      return snap.docs.some((d) => d.id !== id);
    });
    const stored = new Map(previous?.variants.map((v) => [v.id, v.inventoryQuantity]) ?? []);
    const storedSupplier = new Map(previous?.variants.map((v) => [v.id, v.supplier ?? null]) ?? []);
    const variants = input.variants.map((input) => {
      // Supplier links are set by the import and sync, never by an edit that doesn't send them.
      const supplier = input.supplier ?? storedSupplier.get(input.id) ?? null;
      // Firestore rejects undefined fields, so unlinked variants omit the key entirely.
      const v: ProductVariant = { ...input };
      delete v.supplier;
      if (supplier) v.supplier = supplier;
      const current = stored.get(v.id);
      if (current === undefined || !stockBaseline) return v;
      const base = stockBaseline[v.id];
      return {
        ...v,
        inventoryQuantity: base === undefined ? current : current + (v.inventoryQuantity - base),
      };
    });
    const collectionIds =
      previous && collectionBaseline
        ? mergeCollectionIds(previous.collectionIds, collectionBaseline, input.collectionIds)
        : input.collectionIds;
    const now = new Date().toISOString();
    const data = { ...input, variants, collectionIds, handle, createdAt: previous?.createdAt ?? now, updatedAt: now };
    tx.set(ref, data);
    return { product: { id, ...data }, previous };
  });
}

export async function deleteProducts(ids: string[]): Promise<void> {
  const batch = getAdminDb().batch();
  for (const id of ids) batch.delete(productsCol().doc(id));
  await batch.commit();
}

/** Returns the ids that existed and were updated. `expectedModel` works as in `saveProduct`. */
export async function setProductsStatus(
  ids: string[],
  status: ProductStatus,
  expectedModel?: FulfillmentModel,
): Promise<string[]> {
  return getAdminDb().runTransaction(async (tx) => {
    if (expectedModel) await assertModelInTransaction(tx, expectedModel);
    const snaps = await tx.getAll(...ids.map((id) => productsCol().doc(id)));
    const existing = snaps.filter((s) => s.exists).map((s) => s.id);
    const now = new Date().toISOString();
    for (const id of existing) tx.update(productsCol().doc(id), { status, updatedAt: now });
    return existing;
  });
}
