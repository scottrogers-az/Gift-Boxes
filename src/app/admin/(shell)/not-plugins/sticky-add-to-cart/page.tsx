import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getStickyCartSettings } from "@/features/not-plugins/server/settings";
import { StickyCartForm } from "@/features/not-plugins/components/sticky-cart-form";

export default async function StickyAddToCartPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Sticky add to cart"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <StickyCartForm initial={await getStickyCartSettings()} />
    </AdminPage>
  );
}
