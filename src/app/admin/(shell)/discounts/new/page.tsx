import { requirePermission } from "@/features/staff/server/access";
import { loadDiscountEditorData } from "@/features/discounts/server/editor-data";
import { DiscountForm } from "@/features/discounts/components/discount-form";

export default async function NewDiscountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("discounts");
  const kind = (await searchParams).type === "products" ? "products" : "order";
  const data = await loadDiscountEditorData();
  return <DiscountForm key={kind} discount={null} kind={kind} {...data} />;
}
