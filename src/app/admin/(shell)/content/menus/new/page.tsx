import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { listLinkTargets } from "@/features/navigation/server/link-targets";
import { MenuEditor } from "@/features/navigation/components/menu-editor";

export default async function NewMenuPage() {
  await requirePermission("content");
  return (
    <AdminPage title="Add menu" backHref="/admin/content/menus" backLabel="Menus">
      <MenuEditor handle={null} initial={{ title: "", handle: "", items: [] }} targets={await listLinkTargets()} deletable={false} />
    </AdminPage>
  );
}
