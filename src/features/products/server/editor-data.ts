import "server-only";

import { isStorageConfigured } from "@/lib/storage/server";
import { listAllCollections } from "@/features/collections/server/repo";
import { listAllProducts } from "./repo";

const uniqueSorted = (values: (string | null)[]) =>
  Array.from(new Set(values.filter((v): v is string => Boolean(v)))).sort((a, b) => a.localeCompare(b));

export async function loadProductEditorData() {
  const [products, collections, storageConfigured] = await Promise.all([
    listAllProducts(),
    listAllCollections(),
    isStorageConfigured(),
  ]);
  return {
    collections: collections.map((c) => ({ id: c.id, title: c.title })),
    storageConfigured,
    suggestions: {
      vendors: uniqueSorted(products.map((p) => p.vendor)),
      productTypes: uniqueSorted(products.map((p) => p.productType)),
      tags: uniqueSorted(products.flatMap((p) => p.tags)),
    },
  };
}
