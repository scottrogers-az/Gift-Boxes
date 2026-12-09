import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import { MenusTable } from "@/features/navigation/components/menus-table";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/features/staff/server/access";
import { listMenus } from "@/features/navigation/server/menus";

export default async function MenusPage() {
  await requirePermission("content");
  const menus = await listMenus();

  return (
    <AdminPage
      title="Menus"
      subtitle="Menus are the navigation links in your store's header and footer."
      backHref="/admin/content"
      backLabel="Content"
      primaryAction={<Button render={<Link href="/admin/content/menus/new" />}>Create menu</Button>}
    >
      <MenusTable menus={menus} />
    </AdminPage>
  );
}
