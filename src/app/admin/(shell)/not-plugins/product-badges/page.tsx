import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getProductBadgeSettings } from "@/features/not-plugins/server/settings";
import { ProductBadgesForm } from "@/features/not-plugins/components/product-badges-form";

export default async function ProductBadgesPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Product badges"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <ProductBadgesForm initial={await getProductBadgeSettings()} />
    </AdminPage>
  );
}
