import { notFound } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { getProduct } from "@/features/products/server/repo";
import { loadProductEditorData } from "@/features/products/server/editor-data";
import { ProductForm } from "@/features/products/components/product-form";
import { FULFILLMENT_MODEL_INFO } from "@/features/fulfillment/types";

export default async function ProductEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("products");
  const { id } = await params;
  const [product, data] = await Promise.all([getProduct(id), loadProductEditorData()]);
  if (!product) notFound();
  const provider = product.variants.find((v) => v.supplier)?.supplier?.provider;
  return (
    <ProductForm
      key={product.updatedAt}
      product={product}
      reservedId={product.id}
      supplierName={provider ? FULFILLMENT_MODEL_INFO[provider].supplier : null}
      {...data}
    />
  );
}
