import { RecentlyViewed } from "@/components/products/recently-viewed";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "recently-viewed",
  name: "Recently viewed",
  settings: [
    { type: "text", id: "heading", label: "Heading", default: "Recently viewed" },
    { type: "range", id: "products_to_show", label: "Products to show", min: 2, max: 8, step: 1, default: 4 },
    SCHEME_SETTING,
    ...paddingSettings(32, 64),
  ],
  presets: [{ name: "Recently viewed" }],
};

export function Component({ section, context }: SectionProps) {
  const s = section.settings;
  return (
    <SectionShell settings={s} className={context.preview ? undefined : "[&:not(:has(.product-card))]:hidden"}>
      <RecentlyViewed
        excludeId={context.product?.id}
        max={settingNumber(s, "products_to_show", 4)}
        title={settingText(s, "heading")}
        emptyHint={
          context.preview
            ? "Shoppers see the products they viewed most recently here. Open a few products in this preview to fill it."
            : undefined
        }
      />
    </SectionShell>
  );
}
