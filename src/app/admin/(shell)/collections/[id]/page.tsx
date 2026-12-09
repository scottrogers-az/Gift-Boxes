import { notFound } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { getCollection } from "@/features/collections/server/repo";
import { loadCollectionEditorData } from "@/features/collections/server/editor-data";
import { CollectionForm } from "@/features/collections/components/collection-form";

export default async function CollectionEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("products");
  const collection = await getCollection((await params).id);
  if (!collection) notFound();
  const data = await loadCollectionEditorData(collection);
  return <CollectionForm key={collection.updatedAt} collection={collection} reservedId={collection.id} {...data} />;
}
