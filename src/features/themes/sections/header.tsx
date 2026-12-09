import { SiteHeader } from "@/components/storefront/site-header";
import { SCHEME_SETTING } from "@/components/storefront/section-shell";
import { getMenu } from "@/features/navigation/server/menus";
import { schemeClass } from "@/features/themes/css";
import { menuLinks } from "@/features/themes/links";
import { settingBool, settingText } from "@/features/themes/settings";
import { storeHomeHref } from "@/lib/storefront/home-href";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "header",
  name: "Header",
  groups: ["header"],
  main: true,
  settings: [
    { type: "menu", id: "menu", label: "Menu", default: "main-menu" },
    {
      type: "select",
      id: "layout",
      label: "Logo position",
      options: [
        { value: "logo-left", label: "Left" },
        { value: "logo-center", label: "Center" },
      ],
      default: "logo-left",
    },
    { type: "checkbox", id: "sticky", label: "Sticky header", default: true },
    { type: "checkbox", id: "show_search", label: "Show search", default: true },
    SCHEME_SETTING,
  ],
  presets: [{ name: "Header" }],
};

export async function Component({ section, context }: SectionProps) {
  const s = section.settings;
  const menu = await getMenu(settingText(s, "menu") || "main-menu");
  return (
    <SiteHeader
      storeName={context.storeName}
      homeHref={storeHomeHref()}
      logo={settingText(context.theme.settings, "logo")}
      menu={menuLinks(menu)}
      layout={settingText(s, "layout") === "logo-center" ? "logo-center" : "logo-left"}
      sticky={settingBool(s, "sticky")}
      showSearch={settingBool(s, "show_search")}
      schemeClass={schemeClass(s.color_scheme)}
    />
  );
}
