import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { SCHEME_SETTING } from "@/components/storefront/section-shell";
import { schemeClass } from "@/features/themes/css";
import { themeHref } from "@/features/themes/links";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "image-banner",
  name: "Image banner",
  settings: [
    { type: "image", id: "image", label: "Image" },
    { type: "text", id: "image_alt", label: "Image description" },
    { type: "range", id: "overlay", label: "Image overlay", min: 0, max: 80, step: 5, unit: "%", default: 20 },
    {
      type: "select",
      id: "height",
      label: "Height",
      options: [
        { value: "small", label: "Small" },
        { value: "medium", label: "Medium" },
        { value: "large", label: "Large" },
      ],
      default: "medium",
    },
    {
      type: "select",
      id: "layout",
      label: "Content placement",
      options: [
        { value: "overlay", label: "On the image" },
        { value: "below", label: "Below the image" },
      ],
      default: "overlay",
    },
    {
      type: "select",
      id: "alignment",
      label: "Content alignment",
      options: [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
      ],
      default: "center",
    },
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Image banner" },
    { type: "textarea", id: "text", label: "Text" },
    { type: "text", id: "button_label", label: "Button label", default: "Shop all" },
    { type: "url", id: "button_link", label: "Button link", default: "/collections/all" },
    { ...SCHEME_SETTING, info: "Used when content sits below the image." },
  ],
  presets: [{ name: "Image banner" }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const image = settingText(s, "image");
  const overlay = settingText(s, "layout") !== "below";
  const center = settingText(s, "alignment") !== "left";
  const height = settingText(s, "height");
  const href = themeHref(s.button_link);

  const content = (
    <div className={cn("max-w-2xl", center && "mx-auto text-center")}>
      {settingText(s, "eyebrow") && <p className="eyebrow mb-4 !text-current opacity-90">{settingText(s, "eyebrow")}</p>}
      {settingText(s, "heading") && <h2 className="h-display">{settingText(s, "heading")}</h2>}
      {settingText(s, "text") && <p className="mt-5 text-base opacity-90 md:text-lg">{settingText(s, "text")}</p>}
      {settingText(s, "button_label") && href && (
        <Link href={href} className={cn("btn mt-8 h-12 px-7", overlay ? "btn-light" : "btn-primary")}>
          {settingText(s, "button_label")}
        </Link>
      )}
    </div>
  );

  return (
    <section className={cn(!overlay && schemeClass(s.color_scheme))}>
      <div
        className={cn(
          "relative overflow-hidden bg-muted",
          height === "small" && "h-[44svh] min-h-[320px]",
          height === "medium" && "h-[62svh] min-h-[420px]",
          height === "large" && "h-[82svh] min-h-[520px]",
        )}
      >
        {image && <Image {...imageProps(image)} alt={settingText(s, "image_alt")} fill sizes="100vw" className="object-cover" />}
        {overlay && (
          <>
            <div className="absolute inset-0 bg-black" style={{ opacity: settingNumber(s, "overlay", 20) / 100 }} aria-hidden />
            <div className="page-width relative flex h-full items-center text-[#FBF8F3]">
              <div className="w-full">{content}</div>
            </div>
          </>
        )}
      </div>
      {!overlay && <div className="page-width py-14 md:py-20">{content}</div>}
    </section>
  );
}
