import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { listDiscounts } from "@/features/discounts/server/repo";
import { discountStatus } from "@/features/discounts/validate";
import { DiscountsIndex } from "@/features/discounts/components/discounts-index";

export default async function DiscountsPage() {
  await requirePermission("discounts");
  const [discounts, store] = await Promise.all([listDiscounts(), getStoreSettings()]);
  const now = new Date();
  return (
    <DiscountsIndex
      discounts={discounts.map((d) => ({ ...d, status: discountStatus(d, now) }))}
      currencyCode={store.currencyCode}
    />
  );
}
