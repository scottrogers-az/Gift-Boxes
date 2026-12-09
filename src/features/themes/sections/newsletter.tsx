import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { renderMarkdown } from "@/features/content/markdown";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "newsletter",
  name: "Email signup",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Subscribe to our emails" },
    { type: "richtext", id: "text", label: "Text", default: "Be the first to know about new collections and exclusive offers." },
    { type: "text", id: "button_label", label: "Button label", default: "Subscribe" },
    { ...SCHEME_SETTING, default: "scheme-3" },
    ...paddingSettings(88, 88),
  ],
  presets: [{ name: "Email signup" }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  return (
    <SectionShell settings={s}>
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        {settingText(s, "eyebrow") && <p className="eyebrow mb-4">{settingText(s, "eyebrow")}</p>}
        {settingText(s, "heading") && <h2 className="h2">{settingText(s, "heading")}</h2>}
        {settingText(s, "text") && (
          <div className="rte mt-4 text-lg opacity-80" dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(s, "text")) }} />
        )}
        <NewsletterForm source="newsletter-section" buttonLabel={settingText(s, "button_label") || "Subscribe"} className="mt-8 max-w-md" />
      </div>
    </SectionShell>
  );
}
