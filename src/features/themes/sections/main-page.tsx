import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-page",
  name: "Page content",
  templates: ["page"],
  main: true,
  settings: [SCHEME_SETTING, ...paddingSettings(48, 96)],
  presets: [{ name: "Page content" }],
};

/** `context.page.html` comes from renderMarkdown, which escapes all input. */
export function Component({ section, context }: SectionProps) {
  if (!context.page) return null;
  return (
    <SectionShell settings={section.settings}>
      <article className="mx-auto max-w-3xl">
        <h1 className="h-display">{context.page.title}</h1>
        <div className="rte rte-article mt-10" dangerouslySetInnerHTML={{ __html: context.page.html }} />
      </article>
    </SectionShell>
  );
}
