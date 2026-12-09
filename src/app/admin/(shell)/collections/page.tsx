import { requirePermission } from "@/features/staff/server/access";
import { listAllCollections } from "@/features/collections/server/repo";
import { listAllProducts } from "@/features/products/server/repo";
import { CollectionsIndex } from "@/features/collections/components/collections-index";

export default async function CollectionsPage() {
  await requirePermission("products");
  const [collections, products] = await Promise.all([listAllCollections(), listAllProducts()]);
  const rows = collections.map((collection) => ({
    collection,
    productCount: products.filter((p) => p.collectionIds.includes(collection.id)).length,
  }));
  return <CollectionsIndex rows={rows} />;
}
