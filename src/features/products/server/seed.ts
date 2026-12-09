import "server-only";

import { FieldValue, type CollectionReference } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { sampleCollections, sampleProducts } from "@/features/products/sample-catalog";
import { findProductIdByHandle, productsCol } from "./repo";
import {
  collectionsCol,
  findCollectionIdByHandle,
} from "@/features/collections/server/repo";

function withoutId<T extends { id: string }>(record: T): Omit<T, "id"> {
  const copy: Partial<T> = { ...record };
  delete copy.id;
  return copy as Omit<T, "id">;
}

async function freeDocId(col: CollectionReference, preferred: string): Promise<string> {
  const snap = await col.doc(preferred).get();
  return snap.exists ? col.doc().id : preferred;
}

/** Installs the Bottle Store sample products and collections; skips handles that already exist. */
export async function seedSampleStore(): Promise<{
  productsCreated: number;
  collectionsCreated: number;
}> {
  const batch = getAdminDb().batch();
  const now = new Date().toISOString();
  const collectionIds = new Map<string, string>();
  let collectionsCreated = 0;
  let productsCreated = 0;

  for (const collection of sampleCollections()) {
    const existing = await findCollectionIdByHandle(collection.handle);
    if (existing) {
      collectionIds.set(collection.handle, existing);
      continue;
    }
    const id = await freeDocId(collectionsCol(), collection.id);
    collectionIds.set(collection.handle, id);
    batch.set(collectionsCol().doc(id), {
      ...withoutId(collection),
      productOrder: [],
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    collectionsCreated++;
  }

  const order = new Map<string, string[]>();
  for (const product of sampleProducts()) {
    if (await findProductIdByHandle(product.handle)) continue;
    const id = await freeDocId(productsCol(), product.id);
    const memberOf = product.collectionIds
      .map((handle) => collectionIds.get(handle))
      .filter((cid): cid is string => Boolean(cid));
    for (const cid of memberOf) order.set(cid, [...(order.get(cid) ?? []), id]);
    batch.set(productsCol().doc(id), {
      ...withoutId(product),
      collectionIds: memberOf,
      createdAt: now,
      updatedAt: now,
    });
    productsCreated++;
  }

  for (const [cid, ids] of order) {
    batch.set(
      collectionsCol().doc(cid),
      { productOrder: FieldValue.arrayUnion(...ids) },
      { merge: true },
    );
  }

  await batch.commit();
  return { productsCreated, collectionsCreated };
}
