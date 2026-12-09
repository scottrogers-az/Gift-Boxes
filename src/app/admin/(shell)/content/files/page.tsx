import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { listFiles } from "@/features/content/server/files";
import { isStorageConfigured } from "@/lib/storage/server";
import { FilesManager } from "@/features/content/components/files-manager";

export default async function FilesPage() {
  await requirePermission("content");
  const [files, storageReady] = await Promise.all([listFiles(), isStorageConfigured()]);

  return (
    <AdminPage title="Files" backHref="/admin/content" backLabel="Content">
      <FilesManager files={files} storageReady={storageReady} />
    </AdminPage>
  );
}
