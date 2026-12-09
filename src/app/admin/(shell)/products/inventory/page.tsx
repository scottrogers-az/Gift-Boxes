import { requirePermission } from "@/features/staff/server/access";
import { listInventoryProducts } from "@/features/inventory/server/adjust";
import { InventoryTable } from "@/features/inventory/components/inventory-table";
import { getFulfillmentModel } from "@/features/fulfillment/server/settings";

const NOTICES = {
  own: undefined,
  cj: "Stock comes from CJ Dropshipping and updates every day. It can't be edited here.",
  printful: "Printful makes products to order, so there's no stock to track.",
} as const;

export default async function InventoryPage() {
  await requirePermission("inventory");
  const [products, model] = await Promise.all([listInventoryProducts(), getFulfillmentModel()]);
  return <InventoryTable products={products} notice={NOTICES[model]} />;
}
