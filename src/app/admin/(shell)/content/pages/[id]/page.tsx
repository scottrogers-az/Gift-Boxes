import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminBadge } from "@/components/admin/status-badge";
import { requirePermission } from "@/features/staff/server/access";
import { getPageById } from "@/features/content/server/pages";
import { PageEditor } from "@/features/content/components/page-editor";

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("content");
  const { id } = await params;
  const page = await getPageById(id);
  if (!page) notFound();

  return (
    <AdminPage
      title={page.title}
      titleMetadata={page.published ? <AdminBadge tone="success">Visible</AdminBadge> : <AdminBadge>Hidden</AdminBadge>}
      backHref="/admin/content"
      backLabel="Pages"
    >
      <PageEditor
        id={page.id}
        initial={{
          title: page.title,
          body: page.body,
          handle: page.handle,
          published: page.published,
          seo: { title: page.seo.title ?? "", description: page.seo.description ?? "" },
        }}
      />
    </AdminPage>
  );
}
