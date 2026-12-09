import "server-only";

import { isStorageConfigured } from "@/lib/storage/server";
import { listAllProducts } from "@/features/products/server/repo";
import { featuredImage } from "@/features/products/variants";
import type { Collection } from "@/features/collections/types";
import type { CollectionProductOption } from "@/features/collections/components/collection-form";

export async function loadCollectionEditorData(collection: Collection | null) {
  const [products, storageConfigured] = await Promise.all([listAllProducts(), isStorageConfigured()]);
  const options: CollectionProductOption[] = products
    .map((p) => ({ id: p.id, title: p.title, status: p.status, image: featuredImage(p)?.src ?? null }))
    .sort((a, b) => a.title.localeCompare(b.title));

  let memberIds: string[] = [];
  if (collection) {
    const members = new Set(products.filter((p) => p.collectionIds.includes(collection.id)).map((p) => p.id));
    const ordered = collection.productOrder.filter((id) => members.has(id));
    memberIds = [...ordered, ...[...members].filter((id) => !ordered.includes(id))];
  }
  return { products: options, memberIds, storageConfigured };
}
