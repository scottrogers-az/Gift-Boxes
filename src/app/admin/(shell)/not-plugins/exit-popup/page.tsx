import { AdminPage } from "@/components/admin/admin-page";
import { ExitPopupAdmin } from "@/components/dashboard/modal-settings";
import { requirePermission } from "@/features/staff/server/access";

export default async function ExitPopupPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Exit popup"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <ExitPopupAdmin />
    </AdminPage>
  );
}
