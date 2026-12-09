import { TestimonialsList, type Testimonial } from "@/components/storefront/testimonials-list";
import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { ReviewForm } from "@/components/landing/review-form";
import { settingBool, settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "testimonials",
  name: "Testimonials",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "What customers say" },
    {
      type: "checkbox",
      id: "use_reviews",
      label: "Show featured reviews",
      info: "Approved reviews marked as featured in Marketing → Product reviews replace the testimonials below.",
      default: true,
    },
    { type: "range", id: "max", label: "Maximum to show", min: 1, max: 9, step: 1, default: 3 },
    { type: "checkbox", id: "show_review_form", label: "Show “Leave a review” button", default: false },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  blocks: [
    {
      type: "testimonial",
      name: "Testimonial",
      settings: [
        { type: "textarea", id: "quote", label: "Quote", default: "Add a customer quote here." },
        { type: "text", id: "author", label: "Author", default: "Customer name" },
        { type: "text", id: "detail", label: "Detail", default: "Verified buyer" },
        { type: "range", id: "rating", label: "Stars", min: 0, max: 5, step: 1, default: 5 },
      ],
    },
  ],
  maxBlocks: 9,
  presets: [{ name: "Testimonials", blocks: [{ type: "testimonial" }, { type: "testimonial" }, { type: "testimonial" }] }],
};

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const fallback: Testimonial[] = section.blocks
    .filter((b) => !b.disabled)
    .map((b) => ({
      id: b.id,
      quote: settingText(b.settings, "quote"),
      author: settingText(b.settings, "author"),
      detail: settingText(b.settings, "detail"),
      rating: settingNumber(b.settings, "rating", 5),
    }));
  return (
    <SectionShell settings={s}>
      <SectionHeading eyebrow={settingText(s, "eyebrow")} heading={settingText(s, "heading")} />
      <TestimonialsList fallback={fallback} useReviews={settingBool(s, "use_reviews")} max={settingNumber(s, "max", 3)} />
      {settingBool(s, "show_review_form") && (
        <div className="mt-10 text-center">
          <ReviewForm />
        </div>
      )}
    </SectionShell>
  );
}
