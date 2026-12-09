import Link from "next/link";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { renderMarkdown } from "@/features/content/markdown";
import { themeHref } from "@/features/themes/links";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "rich-text",
  name: "Rich text",
  settings: [
    {
      type: "select",
      id: "alignment",
      label: "Alignment",
      options: [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
      ],
      default: "center",
    },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  blocks: [
    {
      type: "heading",
      name: "Heading",
      settings: [
        { type: "text", id: "heading", label: "Heading", default: "Talk about your brand" },
        {
          type: "select",
          id: "size",
          label: "Size",
          options: [
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ],
          default: "medium",
        },
      ],
    },
    {
      type: "text",
      name: "Text",
      settings: [{ type: "richtext", id: "text", label: "Text", default: "Share information about your brand with your customers." }],
    },
    {
      type: "button",
      name: "Button",
      settings: [
        { type: "text", id: "label", label: "Label", default: "Shop now" },
        { type: "url", id: "link", label: "Link", default: "/collections/all" },
        {
          type: "select",
          id: "style",
          label: "Style",
          options: [
            { value: "primary", label: "Solid" },
            { value: "outline", label: "Outline" },
          ],
          default: "primary",
        },
      ],
    },
  ],
  maxBlocks: 6,
  presets: [{ name: "Rich text", blocks: [{ type: "heading" }, { type: "text" }, { type: "button" }] }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const center = settingText(s, "alignment") !== "left";
  return (
    <SectionShell settings={s}>
      <div className={cn("flex max-w-3xl flex-col gap-6", center && "mx-auto items-center text-center")}>
        {section.blocks
          .filter((b) => !b.disabled)
          .map((block) => {
            const b = block.settings;
            if (block.type === "heading") {
              return (
                <h2 key={block.id} className={settingText(b, "size") === "large" ? "h-display" : "h2"}>
                  {settingText(b, "heading")}
                </h2>
              );
            }
            if (block.type === "text") {
              return (
                <div
                  key={block.id}
                  className="rte text-lg text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(b, "text")) }}
                />
              );
            }
            const href = themeHref(b.link);
            if (!href || !settingText(b, "label")) return null;
            return (
              <Link
                key={block.id}
                href={href}
                className={cn("btn mt-2 h-12 px-7", settingText(b, "style") === "outline" ? "btn-outline" : "btn-primary")}
              >
                {settingText(b, "label")}
              </Link>
            );
          })}
      </div>
    </SectionShell>
  );
}
