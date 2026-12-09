import { Slideshow, type Slide } from "@/components/storefront/slideshow";
import { themeHref } from "@/features/themes/links";
import { settingBool, settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

const HEIGHTS = ["small", "medium", "large", "full"] as const;

export const schema: SectionSchema = {
  type: "slideshow",
  name: "Slideshow",
  settings: [
    {
      type: "select",
      id: "height",
      label: "Height",
      options: [
        { value: "small", label: "Small" },
        { value: "medium", label: "Medium" },
        { value: "large", label: "Large" },
        { value: "full", label: "Full screen" },
      ],
      default: "large",
    },
    { type: "checkbox", id: "autoplay", label: "Auto-rotate slides", default: true },
    { type: "range", id: "interval", label: "Change slides every", min: 3, max: 10, step: 1, unit: "s", default: 6 },
    { type: "text", id: "accessibility_label", label: "Slideshow description", default: "Featured" },
  ],
  blocks: [
    {
      type: "slide",
      name: "Slide",
      settings: [
        { type: "image", id: "image", label: "Image" },
        { type: "text", id: "image_alt", label: "Image description" },
        { type: "text", id: "eyebrow", label: "Subheading" },
        { type: "text", id: "heading", label: "Heading", default: "Image slide" },
        { type: "textarea", id: "text", label: "Text" },
        { type: "text", id: "button_label", label: "Button label", default: "Shop now" },
        { type: "url", id: "button_link", label: "Button link", default: "/collections/all" },
        {
          type: "select",
          id: "position",
          label: "Content position",
          options: [
            { value: "bottom-left", label: "Bottom left" },
            { value: "left", label: "Middle left" },
            { value: "center", label: "Center" },
          ],
          default: "bottom-left",
        },
        { type: "range", id: "overlay", label: "Image overlay", min: 0, max: 80, step: 5, unit: "%", default: 25 },
      ],
    },
  ],
  maxBlocks: 5,
  presets: [{ name: "Slideshow", blocks: [{ type: "slide" }, { type: "slide" }] }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const slides: Slide[] = section.blocks
    .filter((b) => !b.disabled)
    .map((b) => {
      const v = b.settings;
      const position = settingText(v, "position");
      return {
        id: b.id,
        image: settingText(v, "image"),
        imageAlt: settingText(v, "image_alt"),
        eyebrow: settingText(v, "eyebrow"),
        heading: settingText(v, "heading"),
        text: settingText(v, "text"),
        buttonLabel: settingText(v, "button_label"),
        buttonHref: themeHref(v.button_link),
        position: position === "left" || position === "center" ? position : "bottom-left",
        overlay: settingNumber(v, "overlay", 25),
      };
    });
  const height = settingText(s, "height");
  return (
    <Slideshow
      slides={slides}
      height={(HEIGHTS as readonly string[]).includes(height) ? (height as (typeof HEIGHTS)[number]) : "large"}
      autoplay={settingBool(s, "autoplay")}
      intervalSeconds={settingNumber(s, "interval", 6)}
      label={settingText(s, "accessibility_label") || "Slideshow"}
    />
  );
}
