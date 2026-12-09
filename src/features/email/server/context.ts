import "server-only";

import { formatMoney } from "@/lib/money";
import { addressLines } from "@/components/admin/address-lines";
import { getAppUrl } from "@/features/payments/server/stripe-client";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { getPublishedTheme } from "@/features/themes/server/theme";
import { settingNumber, settingText } from "@/features/themes/settings";
import { schemeColorKey } from "@/features/themes/theme-settings";
import type { SettingValues } from "@/features/themes/types";
import { getProductByHandle, getStorefrontProductsByIds, listProducts } from "@/features/products/server/storefront";
import { priceRange } from "@/features/products/variants";
import type { Product } from "@/features/products/types";
import { getMarketingEmailSettings } from "@/features/marketing/server/email-settings";
import type { EmailProduct, RenderContext } from "@/features/email/render";
import { rankBestSellerIds } from "@/features/orders/server/best-sellers";
import type { EmailDesign } from "@/features/email/types";

const SOCIAL: [string, string][] = [
  ["social_instagram", "Instagram"],
  ["social_facebook", "Facebook"],
  ["social_tiktok", "TikTok"],
  ["social_pinterest", "Pinterest"],
  ["social_youtube", "YouTube"],
  ["social_x", "X"],
];

function toEmailProduct(p: Product, currency: string): EmailProduct {
  const { min, compareAt } = priceRange(p);
  return {
    title: p.title,
    path: `/products/${p.handle}`,
    imageSrc: p.media[0]?.src ?? null,
    price: formatMoney(min, currency),
    compareAt: compareAt && compareAt > min ? formatMoney(compareAt, currency) : null,
  };
}

/**
 * Units sold per product over the last 90 days of paid orders, best first; padded with the
 * newest products when there are few sales (a new store still gets a full block).
 */
async function bestSellers(count: number): Promise<Product[]> {
  const ranked = await rankBestSellerIds();
  const sold = (await getStorefrontProductsByIds(ranked)).slice(0, count);
  if (sold.length >= count) return sold;
  const newest = (await listProducts({ sort: "created-desc", pageSize: count * 2 })).products;
  return [...sold, ...newest.filter((p) => !sold.some((s) => s.id === p.id))].slice(0, count);
}

/** Products for each products block, resolved now (best sellers and collections change over time). */
export async function resolveEmailProducts(design: EmailDesign, currency: string): Promise<Record<string, EmailProduct[]>> {
  const out: Record<string, EmailProduct[]> = {};
  for (const block of design.blocks) {
    if (block.type !== "products") continue;
    const s = block.settings;
    const count = Math.max(1, Math.min(4, settingNumber(s, "count", 2)));
    const source = settingText(s, "source");
    let products: Product[] = [];
    if (source === "manual") {
      const handles = ["product_1", "product_2", "product_3", "product_4"].map((k) => settingText(s, k)).filter(Boolean);
      products = (await Promise.all(handles.slice(0, count).map((h) => getProductByHandle(h)))).filter((p): p is Product => p !== null);
    } else if (source === "collection") {
      const handle = settingText(s, "collection");
      products = handle ? (await listProducts({ collection: handle, pageSize: count })).products : [];
    } else {
      products = await bestSellers(count);
    }
    out[block.id] = products.map((p) => toEmailProduct(p, currency));
  }
  return out;
}

export type BaseRenderContext = Omit<RenderContext, "vars" | "unsubscribeUrl" | "linkParams" | "previewText">;

/** Everything about the store an email needs; per-recipient parts are added by the caller. */
export async function buildBaseContext(design: EmailDesign): Promise<BaseRenderContext> {
  const [appUrl, store, theme, marketing] = await Promise.all([
    getAppUrl(),
    getStoreSettings(),
    getPublishedTheme(),
    getMarketingEmailSettings(),
  ]);
  return {
    appUrl,
    storeName: store.name,
    footerAddress: marketing.footerAddress.trim() || addressLines(store.address).join(", "),
    themeLogo: settingText(theme.settings, "logo") || null,
    social: SOCIAL.map(([key, label]) => ({ label, url: settingText(theme.settings, key) })).filter((l) => /^https:\/\//.test(l.url)),
    products: await resolveEmailProducts(design, store.currencyCode),
  };
}

/** A new campaign's brand colours, taken from the theme's first colour scheme. */
export async function themeBrandSettings(): Promise<SettingValues> {
  const theme = await getPublishedTheme();
  const color = (role: "background" | "foreground" | "accent" | "button" | "button_text") =>
    settingText(theme.settings, schemeColorKey("scheme-1", role));
  return {
    background: color("background"),
    text: color("foreground"),
    accent: color("accent"),
    button: color("button"),
    button_text: color("button_text"),
  };
}

/** A stand-in cart (two products) so the cart block shows in previews and test sends. */
export async function sampleCart(appUrl: string, currency: string): Promise<RenderContext["cart"]> {
  const { products } = await listProducts({ sort: "created-desc", pageSize: 2 });
  if (products.length === 0) return null;
  return {
    lines: products.map((p, i) => ({
      title: p.title,
      variantTitle: null,
      quantity: i + 1,
      price: formatMoney(priceRange(p).min * (i + 1), currency),
      imageSrc: p.media[0]?.src ?? null,
    })),
    recoveryUrl: `${appUrl}/cart`,
  };
}

export function campaignLinkParams(campaign: { id: string; utm: { source: string; medium: string; campaign: string } }): Record<string, string> {
  return {
    utm_source: campaign.utm.source,
    utm_medium: campaign.utm.medium,
    utm_campaign: campaign.utm.campaign,
    mc: campaign.id,
  };
}

export const SAMPLE_VARS: Record<string, string> = {
  first_name: "Alex",
  last_name: "Doe",
  email: "alex@example.com",
  city: "Melbourne",
  province: "VIC",
  country: "Australia",
};
