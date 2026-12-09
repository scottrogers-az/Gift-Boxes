import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { renderMarkdown } from "@/features/content/markdown";
import { themeHref } from "@/features/themes/links";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "image-with-text",
  name: "Image with text",
  settings: [
    { type: "image", id: "image", label: "Image" },
    { type: "text", id: "image_alt", label: "Image description" },
    {
      type: "select",
      id: "layout",
      label: "Desktop image placement",
      options: [
        { value: "image-first", label: "Image first" },
        { value: "image-second", label: "Image second" },
      ],
      default: "image-first",
    },
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Image with text" },
    { type: "richtext", id: "text", label: "Text", default: "Pair text with an image to tell your story." },
    { type: "text", id: "button_label", label: "Button label" },
    { type: "url", id: "button_link", label: "Button link" },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  presets: [{ name: "Image with text" }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const image = settingText(s, "image");
  const href = themeHref(s.button_link);
  return (
    <SectionShell settings={s}>
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16 lg:gap-24">
        <div
          className={cn(
            "relative aspect-[4/5] overflow-hidden rounded-[var(--media-radius)] bg-muted",
            settingText(s, "layout") === "image-second" && "md:order-2",
          )}
        >
          {image && (
            <Image {...imageProps(image)} alt={settingText(s, "image_alt")} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
          )}
        </div>
        <div className="max-w-lg">
          {settingText(s, "eyebrow") && <p className="eyebrow mb-4">{settingText(s, "eyebrow")}</p>}
          {settingText(s, "heading") && <h2 className="h2">{settingText(s, "heading")}</h2>}
          {settingText(s, "text") && (
            <div className="rte mt-6 text-[1.02rem] text-muted-foreground" dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(s, "text")) }} />
          )}
          {settingText(s, "button_label") && href && (
            <Link href={href} className="btn btn-primary mt-8 h-12 px-7">
              {settingText(s, "button_label")}
            </Link>
          )}
        </div>
      </div>
    </SectionShell>
  );
}
