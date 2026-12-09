import { AdminPage } from "@/components/admin/admin-page";
import { SalesPopAdmin } from "@/components/dashboard/sales-pop-settings";
import { requirePermission } from "@/features/staff/server/access";

export default async function SalesPopPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Sales pop"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
    >
      <SalesPopAdmin />
    </AdminPage>
  );
}
