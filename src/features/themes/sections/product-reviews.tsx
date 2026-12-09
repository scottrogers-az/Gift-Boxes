import { BadgeCheck } from "lucide-react";
import { StarRating } from "@/components/products/star-rating";
import {
  SCHEME_SETTING,
  SectionHeading,
  SectionShell,
  paddingSettings,
} from "@/components/storefront/section-shell";
import {
  getProductReviews,
  ratingSummary,
} from "@/features/reviews/server/reviews";
import {
  settingBool,
  settingNumber,
  settingText,
} from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "product-reviews",
  name: "Product reviews",
  templates: ["product"],
  settings: [
    {
      type: "text",
      id: "heading",
      label: "Heading",
      default: "Customer reviews",
    },
    {
      type: "range",
      id: "max",
      label: "Reviews to show",
      min: 3,
      max: 30,
      step: 1,
      default: 10,
    },
    {
      type: "checkbox",
      id: "hide_when_empty",
      label: "Hide when there are no reviews",
      default: true,
    },
    SCHEME_SETTING,
    ...paddingSettings(48, 64),
  ],
  presets: [{ name: "Product reviews" }],
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export async function Component({ section, context }: SectionProps) {
  if (!context.product) return null;
  const s = section.settings;
  const reviews = await getProductReviews(context.product.id);
  if (reviews.length === 0 && settingBool(s, "hide_when_empty")) return null;
  const { average, count } = ratingSummary(reviews);
  return (
    <SectionShell settings={s}>
      <div id="reviews" className="mx-auto max-w-3xl scroll-mt-24">
        <SectionHeading heading={settingText(s, "heading")} />
        {count > 0 ? (
          <>
            <div className="mb-6 flex items-center gap-3">
              <span className="text-3xl font-semibold tabular-nums">
                {average.toFixed(1)}
              </span>
              <StarRating rating={average} count={count} size="md" />
            </div>
            <ul className="divide-border border-border divide-y border-t">
              {reviews.slice(0, settingNumber(s, "max", 10)).map((r) => (
                <li key={r.id} className="py-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StarRating rating={r.rating} showCount={false} />
                    <span className="text-sm font-medium">{r.authorName}</span>
                    {r.verified && (
                      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                        <BadgeCheck className="size-3.5" aria-hidden />
                        Verified buyer
                      </span>
                    )}
                    <span className="text-muted-foreground text-xs">
                      {formatDate(r.createdAt)}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-2 text-sm whitespace-pre-line">
                    {r.body}
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">No reviews yet.</p>
        )}
      </div>
    </SectionShell>
  );
}
