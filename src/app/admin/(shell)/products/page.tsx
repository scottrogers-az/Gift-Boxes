import { requirePermission } from "@/features/staff/server/access";
import { listAllProducts } from "@/features/products/server/repo";
import { ProductsIndex } from "@/features/products/components/products-index";
import { getFulfillmentSettings } from "@/features/fulfillment/server/settings";

export default async function ProductsPage() {
  await requirePermission("products");
  const [products, { model }] = await Promise.all([listAllProducts(), getFulfillmentSettings()]);
  return <ProductsIndex products={products} model={model} />;
}
