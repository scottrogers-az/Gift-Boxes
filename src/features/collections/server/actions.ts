"use server";

import { revalidateTag } from "next/cache";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import type { ActionResult } from "@/features/products/action-result";
import { productsCol } from "@/features/products/server/repo";
import { COLLECTIONS_TAG, PRODUCTS_TAG } from "@/features/products/server/storefront";
import type { Collection } from "@/features/collections/types";
import {
  deleteCollection,
  getCollection,
  newCollectionId,
  normalizeCollectionInput,
  saveCollection,
} from "./repo";

const FIRESTORE_ID = /^[A-Za-z0-9]{20}$/;

/** Writes membership onto Product.collectionIds so it stays the single source of truth. */
async function syncMembership(collectionId: string, productIds: string[]): Promise<void> {
  const db = getAdminDb();
  const current = await productsCol().where("collectionIds", "array-contains", collectionId).get();
  const wanted = new Set(productIds);
  const currentIds = new Set(current.docs.map((d) => d.id));
  const ops: { id: string; add: boolean }[] = [
    ...[...currentIds].filter((id) => !wanted.has(id)).map((id) => ({ id, add: false })),
    ...[...wanted].filter((id) => !currentIds.has(id)).map((id) => ({ id, add: true })),
  ];
  if (ops.length === 0) return;

  const existing = await db.getAll(...ops.map((op) => productsCol().doc(op.id)));
  const present = new Set(existing.filter((s) => s.exists).map((s) => s.id));
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + 400)) {
      if (!present.has(op.id)) continue;
      batch.update(productsCol().doc(op.id), {
        collectionIds: op.add ? FieldValue.arrayUnion(collectionId) : FieldValue.arrayRemove(collectionId),
      });
    }
    await batch.commit();
  }
}

export async function saveCollectionAction(
  id: string | null,
  input: { published?: boolean; productIds?: unknown } & Record<string, unknown>,
  reservedId?: string,
): Promise<ActionResult<{ collection: Collection }>> {
  await requirePermission("products");
  const previous = id ? await getCollection(id) : null;
  if (id && !previous) return { ok: false, error: "Collection not found." };

  const publishedAt = input.published
    ? previous?.publishedAt ?? new Date().toISOString()
    : null;
  const normalized = normalizeCollectionInput({
    ...input,
    productOrder: input.productIds,
    publishedAt,
  });
  if (!normalized.ok) return normalized;

  const collectionId =
    id ??
    (reservedId && FIRESTORE_ID.test(reservedId) && !(await getCollection(reservedId))
      ? reservedId
      : newCollectionId());

  try {
    const collection = await saveCollection(collectionId, normalized.value);
    await syncMembership(collectionId, normalized.value.productOrder);
    revalidateTag(COLLECTIONS_TAG);
    revalidateTag(PRODUCTS_TAG);
    return { ok: true, collection };
  } catch (err) {
    console.error("Collection save failed", err);
    return { ok: false, error: "Couldn't save the collection. Try again." };
  }
}

export async function deleteCollectionAction(id: string): Promise<ActionResult> {
  await requirePermission("products");
  if (!(await getCollection(id))) return { ok: false, error: "Collection not found." };
  await syncMembership(id, []);
  await deleteCollection(id);
  revalidateTag(COLLECTIONS_TAG);
  revalidateTag(PRODUCTS_TAG);
  return { ok: true };
}
