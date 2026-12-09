import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCardGrid } from "@/components/products/product-card-grid";
import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { listProducts } from "@/features/products/server/storefront";
import { settingBool, settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "featured-collection",
  name: "Featured collection",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Featured products" },
    { type: "collection", id: "collection", label: "Collection", info: "Leave empty to show all products." },
    { type: "range", id: "products_to_show", label: "Products to show", min: 2, max: 16, step: 1, default: 4 },
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 5, step: 1, default: 4 },
    {
      type: "select",
      id: "heading_alignment",
      label: "Heading alignment",
      options: [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
      ],
      default: "left",
    },
    { type: "checkbox", id: "show_view_all", label: "Show “View all” link", default: true },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  presets: [{ name: "Featured collection" }],
};

export async function Component({ section }: SectionProps) {
  const s = section.settings;
  const handle = settingText(s, "collection");
  const { products, total } = await listProducts({
    collection: handle || undefined,
    pageSize: settingNumber(s, "products_to_show", 4),
  });
  if (products.length === 0) return null;
  const viewAll = `/collections/${handle || "all"}`;
  const showViewAll = settingBool(s, "show_view_all") && total > products.length;

  return (
    <SectionShell settings={s}>
      <SectionHeading
        eyebrow={settingText(s, "eyebrow")}
        heading={settingText(s, "heading")}
        align={settingText(s, "heading_alignment") === "center" ? "center" : "left"}
        action={
          showViewAll && settingText(s, "heading_alignment") !== "center" ? (
            <Link href={viewAll} className="link-arrow">
              View all <ArrowRight className="size-4" />
            </Link>
          ) : undefined
        }
      />
      <ProductCardGrid products={products} columns={settingNumber(s, "columns", 4)} />
      {showViewAll && settingText(s, "heading_alignment") === "center" && (
        <div className="mt-12 text-center">
          <Link href={viewAll} className="btn btn-outline h-11 px-7">
            View all
          </Link>
        </div>
      )}
    </SectionShell>
  );
}
