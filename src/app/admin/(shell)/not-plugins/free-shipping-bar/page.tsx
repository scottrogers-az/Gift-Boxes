import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getFreeShippingBarSettings } from "@/features/not-plugins/server/settings";
import {
  getShippingSettings,
  getStoreSettings,
} from "@/features/settings/server/loaders";
import { freeShippingThreshold } from "@/features/not-plugins/free-shipping-bar";
import { formatMoney } from "@/lib/money";
import { FreeShippingBarForm } from "@/features/not-plugins/components/free-shipping-bar-form";

export default async function FreeShippingBarPage() {
  await requirePermission("marketing");
  const [settings, shipping, store] = await Promise.all([
    getFreeShippingBarSettings(),
    getShippingSettings(),
    getStoreSettings(),
  ]);
  const zones = shipping.zones.map((zone) => {
    const threshold = freeShippingThreshold(zone);
    return {
      name: zone.name || "Unnamed zone",
      label:
        threshold === null
          ? null
          : threshold === 0
            ? "Always free"
            : `Free over ${formatMoney(threshold, store.currencyCode)}`,
    };
  });
  return (
    <AdminPage
      title="Free shipping bar"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <FreeShippingBarForm initial={settings} zones={zones} />
    </AdminPage>
  );
}
