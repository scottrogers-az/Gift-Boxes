import { notFound } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { getDiscount } from "@/features/discounts/server/repo";
import { loadDiscountEditorData } from "@/features/discounts/server/editor-data";
import { DiscountForm } from "@/features/discounts/components/discount-form";

export default async function DiscountPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("discounts");
  const { id } = await params;
  const [discount, data] = await Promise.all([getDiscount(id), loadDiscountEditorData()]);
  if (!discount) notFound();
  return (
    <DiscountForm
      discount={discount}
      kind={discount.appliesTo.type === "all" ? "order" : "products"}
      {...data}
    />
  );
}
