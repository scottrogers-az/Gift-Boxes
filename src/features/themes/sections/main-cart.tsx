import { CartPage } from "@/components/storefront/cart-page";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-cart",
  name: "Cart items",
  templates: ["cart"],
  main: true,
  settings: [
    { type: "text", id: "heading", label: "Heading", default: "Your cart" },
    { type: "textarea", id: "note", label: "Note under subtotal", default: "Taxes, discounts and shipping calculated at checkout." },
    SCHEME_SETTING,
    ...paddingSettings(40, 80),
  ],
  presets: [{ name: "Cart items" }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  return (
    <SectionShell settings={s}>
      <CartPage heading={settingText(s, "heading") || "Your cart"} note={settingText(s, "note")} />
    </SectionShell>
  );
}
