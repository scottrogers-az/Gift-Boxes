import { Plus } from "lucide-react";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { renderMarkdown } from "@/features/content/markdown";
import { settingBool, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "faq",
  name: "FAQ",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading", default: "Support" },
    { type: "text", id: "heading", label: "Heading", default: "Frequently asked questions" },
    { type: "richtext", id: "text", label: "Intro" },
    { type: "checkbox", id: "open_first", label: "Open the first question", default: false },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  blocks: [
    {
      type: "question",
      name: "Question",
      settings: [
        { type: "text", id: "question", label: "Question", default: "Question" },
        { type: "richtext", id: "answer", label: "Answer", default: "Answer" },
      ],
    },
  ],
  maxBlocks: 20,
  presets: [{ name: "FAQ", blocks: [{ type: "question" }, { type: "question" }, { type: "question" }] }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const questions = section.blocks.filter((b) => !b.disabled);
  return (
    <SectionShell settings={s}>
      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-20">
        <div>
          {settingText(s, "eyebrow") && <p className="eyebrow mb-4">{settingText(s, "eyebrow")}</p>}
          {settingText(s, "heading") && <h2 className="h2">{settingText(s, "heading")}</h2>}
          {settingText(s, "text") && (
            <div className="rte mt-5 text-muted-foreground" dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(s, "text")) }} />
          )}
        </div>
        <div className="border-t border-border">
          {questions.map((block, i) => (
            <details key={block.id} className="group/faq border-b border-border" open={i === 0 && settingBool(s, "open_first")}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-[1.05rem] font-medium [&::-webkit-details-marker]:hidden">
                {settingText(block.settings, "question")}
                <Plus className="size-4 shrink-0 transition-transform duration-300 group-open/faq:rotate-45" />
              </summary>
              <div
                className="rte -mt-1 pb-6 text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(block.settings, "answer")) }}
              />
            </details>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}
