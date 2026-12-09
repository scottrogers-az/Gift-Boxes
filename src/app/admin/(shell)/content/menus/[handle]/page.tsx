import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { DEFAULT_MENU_HANDLES, getMenu } from "@/features/navigation/server/menus";
import { listLinkTargets } from "@/features/navigation/server/link-targets";
import { MenuEditor } from "@/features/navigation/components/menu-editor";

export default async function EditMenuPage({ params }: { params: Promise<{ handle: string }> }) {
  await requirePermission("content");
  const { handle } = await params;
  const [menu, targets] = await Promise.all([getMenu(handle), listLinkTargets()]);
  if (!menu) notFound();

  return (
    <AdminPage title={menu.title} backHref="/admin/content/menus" backLabel="Menus">
      <MenuEditor
        handle={menu.handle}
        initial={{ title: menu.title, handle: menu.handle, items: menu.items }}
        targets={targets}
        deletable={!DEFAULT_MENU_HANDLES.includes(menu.handle)}
      />
    </AdminPage>
  );
}
