import Link from "next/link";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-404",
  name: "404 message",
  templates: ["404"],
  main: true,
  settings: [
    { type: "text", id: "heading", label: "Heading", default: "Page not found" },
    { type: "textarea", id: "text", label: "Text", default: "The page you were looking for doesn't exist or has moved." },
    { type: "text", id: "button_label", label: "Button label", default: "Continue shopping" },
    SCHEME_SETTING,
    ...paddingSettings(96, 96),
  ],
  presets: [{ name: "404 message" }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  return (
    <SectionShell settings={s}>
      <div className="mx-auto max-w-xl text-center">
        <p className="eyebrow">404</p>
        <h1 className="h-display mt-4">{settingText(s, "heading")}</h1>
        {settingText(s, "text") && <p className="mt-5 text-lg text-muted-foreground">{settingText(s, "text")}</p>}
        <Link href="/collections/all" className="btn btn-primary mt-10 h-12 px-7">
          {settingText(s, "button_label") || "Continue shopping"}
        </Link>
      </div>
    </SectionShell>
  );
}
