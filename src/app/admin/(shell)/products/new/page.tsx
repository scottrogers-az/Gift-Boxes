import { redirect } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { newProductId } from "@/features/products/server/repo";
import { loadProductEditorData } from "@/features/products/server/editor-data";
import { ProductForm } from "@/features/products/components/product-form";
import { getFulfillmentSettings } from "@/features/fulfillment/server/settings";

export default async function NewProductPage() {
  await requirePermission("products");
  if ((await getFulfillmentSettings()).model !== "own") redirect("/admin/products");
  const data = await loadProductEditorData();
  return <ProductForm product={null} reservedId={newProductId()} {...data} />;
}
