import { ProductCardGrid } from "@/components/products/product-card-grid";
import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { getRelatedProducts } from "@/features/products/server/storefront";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "related-products",
  name: "Related products",
  templates: ["product"],
  settings: [
    { type: "text", id: "heading", label: "Heading", default: "You may also like" },
    { type: "range", id: "products_to_show", label: "Products to show", min: 2, max: 8, step: 1, default: 4 },
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 5, step: 1, default: 4 },
    SCHEME_SETTING,
    ...paddingSettings(48, 64),
  ],
  presets: [{ name: "Related products" }],
};

export async function Component({ section, context }: SectionProps) {
  if (!context.product) return null;
  const s = section.settings;
  const related = await getRelatedProducts(context.product, settingNumber(s, "products_to_show", 4));
  if (related.length === 0) return null;
  return (
    <SectionShell settings={s}>
      <SectionHeading heading={settingText(s, "heading")} />
      <ProductCardGrid products={related} columns={settingNumber(s, "columns", 4)} />
    </SectionShell>
  );
}
