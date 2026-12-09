import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { renderMarkdown } from "@/features/content/markdown";
import { themeHref } from "@/features/themes/links";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "multicolumn",
  name: "Multicolumn",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Multicolumn" },
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 4, step: 1, default: 3 },
    {
      type: "select",
      id: "alignment",
      label: "Column alignment",
      options: [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
      ],
      default: "left",
    },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  blocks: [
    {
      type: "column",
      name: "Column",
      settings: [
        { type: "image", id: "image", label: "Image" },
        { type: "text", id: "number", label: "Label", info: "Shown when there is no image, e.g. 01." },
        { type: "text", id: "title", label: "Heading", default: "Column" },
        { type: "richtext", id: "text", label: "Description", default: "Pair text with an image to focus on your chosen product." },
        { type: "text", id: "link_label", label: "Link label" },
        { type: "url", id: "link", label: "Link" },
      ],
    },
  ],
  maxBlocks: 8,
  presets: [{ name: "Multicolumn", blocks: [{ type: "column" }, { type: "column" }, { type: "column" }] }],
};

const COLUMNS: Record<number, string> = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 lg:grid-cols-4" };

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const center = settingText(s, "alignment") === "center";
  const columns = section.blocks.filter((b) => !b.disabled);
  return (
    <SectionShell settings={s}>
      <SectionHeading eyebrow={settingText(s, "eyebrow")} heading={settingText(s, "heading")} align={center ? "center" : "left"} />
      <div className={cn("grid gap-x-8 gap-y-12", COLUMNS[settingNumber(s, "columns", 3)])}>
        {columns.map((block) => {
          const b = block.settings;
          const image = settingText(b, "image");
          const href = themeHref(b.link);
          return (
            <div key={block.id} className={cn("flex flex-col", center && "items-center text-center")}>
              {image ? (
                <div className="relative mb-6 aspect-[4/3] w-full overflow-hidden rounded-[var(--media-radius)] bg-muted">
                  <Image {...imageProps(image)} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                </div>
              ) : (
                settingText(b, "number") && (
                  <span className="mb-6 font-heading text-5xl leading-none text-[var(--scheme-accent)]">{settingText(b, "number")}</span>
                )
              )}
              <h3 className="h4">{settingText(b, "title")}</h3>
              <div
                className="rte mt-3 text-[0.95rem] text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(b, "text")) }}
              />
              {href && settingText(b, "link_label") && (
                <Link href={href} className="link-arrow mt-4">
                  {settingText(b, "link_label")}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}
