import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { PageEditor } from "@/features/content/components/page-editor";

export default async function NewPagePage() {
  await requirePermission("content");
  return (
    <AdminPage title="Add page" backHref="/admin/content" backLabel="Pages">
      <PageEditor
        id={null}
        initial={{ title: "", body: "", handle: "", published: true, seo: { title: "", description: "" } }}
      />
    </AdminPage>
  );
}
