import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getQuantityBreakSettings } from "@/features/not-plugins/server/settings";
import { loadPickerItems } from "@/features/discounts/server/editor-data";
import { QuantityBreaksForm } from "@/features/not-plugins/components/quantity-breaks-form";

export default async function QuantityBreaksPage() {
  await requirePermission("discounts");
  const [settings, { products, collections }] = await Promise.all([
    getQuantityBreakSettings(),
    loadPickerItems(),
  ]);
  return (
    <AdminPage
      title="Quantity breaks"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <QuantityBreaksForm
        initial={settings}
        products={products}
        collections={collections}
      />
    </AdminPage>
  );
}
