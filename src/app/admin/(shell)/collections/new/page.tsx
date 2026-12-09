import { requirePermission } from "@/features/staff/server/access";
import { newCollectionId } from "@/features/collections/server/repo";
import { loadCollectionEditorData } from "@/features/collections/server/editor-data";
import { CollectionForm } from "@/features/collections/components/collection-form";

export default async function NewCollectionPage() {
  await requirePermission("products");
  const data = await loadCollectionEditorData(null);
  return <CollectionForm collection={null} reservedId={newCollectionId()} {...data} />;
}
