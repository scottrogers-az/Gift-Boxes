import Link from "next/link";
import {
  ProductDetail,
  type ProductInfoBlock,
} from "@/components/products/product-detail";
import {
  SCHEME_SETTING,
  SectionShell,
  paddingSettings,
} from "@/components/storefront/section-shell";
import { interpolate, renderMarkdown } from "@/features/content/markdown";
import { POLICY_HANDLES, type PolicyHandle } from "@/features/content/types";
import {
  getPolicies,
  getStoreSettings,
} from "@/features/settings/server/loaders";
import {
  getBackInStockSettings,
  getProductBadgeSettings,
  getQuantityBreakSettings,
  getStickyCartSettings,
} from "@/features/not-plugins/server/settings";
import { qualifiesForBreaks } from "@/features/not-plugins/quantity-breaks";
import { storeTemplateVars } from "@/features/settings/template-vars";
import { settingBool, settingText } from "@/features/themes/settings";
import { storeHomeHref } from "@/lib/storefront/home-href";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-product",
  name: "Product information",
  templates: ["product"],
  main: true,
  settings: [
    {
      type: "select",
      id: "gallery_layout",
      label: "Desktop media layout",
      options: [
        { value: "stacked", label: "Collage" },
        { value: "thumbnails", label: "Thumbnails" },
      ],
      default: "stacked",
    },
    {
      type: "checkbox",
      id: "enable_zoom",
      label: "Enable image zoom",
      default: true,
    },
    {
      type: "checkbox",
      id: "show_breadcrumbs",
      label: "Show breadcrumbs",
      default: true,
    },
    SCHEME_SETTING,
    ...paddingSettings(24, 64),
  ],
  blocks: [
    { type: "vendor", name: "Vendor", limit: 1, settings: [] },
    { type: "title", name: "Title", limit: 1, settings: [] },
    { type: "rating", name: "Rating", limit: 1, settings: [] },
    {
      type: "price",
      name: "Price",
      limit: 1,
      settings: [
        {
          type: "checkbox",
          id: "show_tax_note",
          label: "Show taxes and shipping note",
          default: false,
        },
      ],
    },
    {
      type: "variant_picker",
      name: "Variant picker",
      limit: 1,
      settings: [
        {
          type: "select",
          id: "picker_type",
          label: "Colour options",
          options: [
            { value: "swatch", label: "Swatches" },
            { value: "pill", label: "Buttons" },
          ],
          default: "swatch",
        },
      ],
    },
    { type: "quantity", name: "Quantity selector", limit: 1, settings: [] },
    {
      type: "buy_buttons",
      name: "Buy buttons",
      limit: 1,
      settings: [
        {
          type: "checkbox",
          id: "show_buy_now",
          label: "Show “Buy it now”",
          default: true,
        },
      ],
    },
    { type: "description", name: "Description", limit: 1, settings: [] },
    {
      type: "text",
      name: "Text",
      settings: [
        { type: "richtext", id: "text", label: "Text", default: "Text block" },
      ],
    },
    {
      type: "collapsible_tab",
      name: "Collapsible tab",
      settings: [
        {
          type: "text",
          id: "heading",
          label: "Heading",
          default: "Collapsible tab",
        },
        {
          type: "select",
          id: "source",
          label: "Content",
          options: [
            { value: "custom", label: "Custom text" },
            { value: "shipping-policy", label: "Shipping policy summary" },
            { value: "refund-policy", label: "Refund policy summary" },
          ],
          default: "custom",
        },
        {
          type: "richtext",
          id: "content",
          label: "Custom text",
          default: "Use this tab for details like materials, care or sizing.",
        },
        {
          type: "checkbox",
          id: "open",
          label: "Open by default",
          default: false,
        },
      ],
    },
  ],
  maxBlocks: 16,
  presets: [{ name: "Product information" }],
};

/** The first couple of paragraphs of a policy, as a tab summary. */
function policySummary(markdown: string): string {
  return markdown
    .split(/\n\s*\n/)
    .filter((p) => p.trim() && !p.trim().startsWith("#"))
    .slice(0, 2)
    .join("\n\n");
}

export async function Component({ section, context }: SectionProps) {
  const product = context.product;
  if (!product) return null;
  const s = section.settings;
  const [policies, store, stickyCart, quantityBreaks, backInStock, badges] =
    await Promise.all([
      getPolicies(),
      getStoreSettings(),
      getStickyCartSettings(),
      getQuantityBreakSettings(),
      getBackInStockSettings(),
      getProductBadgeSettings(),
    ]);
  const vars = storeTemplateVars(store);

  const blocks: ProductInfoBlock[] = section.blocks
    .filter((b) => !b.disabled)
    .map((b) => {
      if (b.type === "text")
        return { ...b, html: renderMarkdown(settingText(b.settings, "text")) };
      if (b.type !== "collapsible_tab") return b;
      const source = settingText(b.settings, "source");
      if ((POLICY_HANDLES as readonly string[]).includes(source)) {
        const policy = policies[source as PolicyHandle];
        const summary = policySummary(interpolate(policy.body, vars));
        const html = summary
          ? `${renderMarkdown(summary)}<p><a href="/policies/${policy.handle}">Read the full ${policy.title.toLowerCase()}</a></p>`
          : "";
        return { ...b, html };
      }
      return { ...b, html: renderMarkdown(settingText(b.settings, "content")) };
    });

  return (
    <SectionShell settings={s}>
      {settingBool(s, "show_breadcrumbs") && (
        <nav
          aria-label="Breadcrumb"
          className="text-muted-foreground mb-6 text-xs"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href={storeHomeHref()} className="hover:text-foreground">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/collections/all" className="hover:text-foreground">
                Products
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-foreground">
              {product.title}
            </li>
          </ol>
        </nav>
      )}
      <ProductDetail
        key={product.id}
        product={product}
        blocks={blocks}
        galleryLayout={
          settingText(s, "gallery_layout") === "thumbnails"
            ? "thumbnails"
            : "stacked"
        }
        zoom={settingBool(s, "enable_zoom")}
        stickyCart={stickyCart.enabled ? stickyCart : null}
        quantityBreaks={
          qualifiesForBreaks(quantityBreaks, product)
            ? quantityBreaks.tiers
            : null
        }
        backInStock={backInStock.enabled ? backInStock : null}
        lowStockThreshold={badges.lowStock ? badges.lowStockThreshold : null}
        trustBadges={
          badges.trustEnabled
            ? {
                guarantees: badges.guarantees,
                paymentMethods: badges.paymentMethods,
              }
            : null
        }
      />
    </SectionShell>
  );
}
