import { AdminPage } from "@/components/admin/admin-page";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { requirePermission } from "@/features/staff/server/access";
import { listPages } from "@/features/content/server/pages";
import { PagesList } from "@/features/content/components/pages-list";

export default async function ContentPagesPage() {
  await requirePermission("content");
  const { pages, seeded } = await listPages();

  return (
    <AdminPage
      title="Pages"
      subtitle={seeded ? undefined : "Showing the sample store's pages. Editing one saves them all to your store."}
      width="full"
      primaryAction={<Button render={<Link href="/admin/content/pages/new" />}>Add page</Button>}
    >
      <PagesList pages={pages} />
    </AdminPage>
  );
}
