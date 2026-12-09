import catalog from "@/config/sample-store/catalog.json";
import { defaultValues, THEME_SETTING_DEFS } from "./theme-settings";
import type { SettingValues, Theme, ThemeTemplate } from "./types";

export const THEME_ID = "meridian";
const THEME_NAME = "Meridian";

// The Bottle Store homepage and templates, served from code until the first editor save.
type SectionSeed = { id: string; type: string; settings?: SettingValues; blocks?: { id: string; type: string; settings?: SettingValues }[] };

function template(...sections: SectionSeed[]): ThemeTemplate {
  return {
    sections: sections.map((s) => ({
      id: s.id,
      type: s.type,
      settings: s.settings ?? {},
      blocks: (s.blocks ?? []).map((b) => ({ id: b.id, type: b.type, settings: b.settings ?? {} })),
    })),
    order: sections.map((s) => s.id),
  };
}

const youMayAlsoLike: SectionSeed = {
  id: "featured",
  type: "featured-collection",
  settings: { heading: "You may also like", products_to_show: 4, show_view_all: false, padding_top: 24 },
};

const store = catalog.store.name;

export const DEFAULT_THEME: Theme = {
  id: THEME_ID,
  name: THEME_NAME,
  role: "main",
  settings: defaultValues(THEME_SETTING_DEFS),
  updatedAt: null,
  groups: {
    header: template(
      { id: "announcement", type: "announcement-bar", settings: { source: "marketing" }, blocks: [{ id: "announcement-1", type: "announcement", settings: { text: "Free shipping on orders over $50", link: "/collections/all", link_label: "Shop now" } }] },
      { id: "header", type: "header" },
    ),
    footer: template({
      id: "footer",
      type: "footer",
      settings: { show_policies: false },
      blocks: [
        { id: "newsletter", type: "newsletter", settings: { heading: "Join the refill club", text: "New colours, restocks and the occasional good deal. No spam." } },
        { id: "menu-shop", type: "menu", settings: { heading: "Shop", menu: "main-menu" } },
        { id: "menu-help", type: "menu", settings: { heading: "Help", menu: "footer" } },
      ],
    }),
  },
  templates: {
    index: template(
      {
        id: "hero",
        type: "slideshow",
        settings: { height: "large", autoplay: true, interval: 6, accessibility_label: `${store} highlights` },
        blocks: [
          {
            id: "slide-outdoors",
            type: "slide",
            settings: {
              image: "/sample/lifestyle/hero-outdoors.webp",
              image_alt: "Insulated bottles on a rock above a mountain lake",
              eyebrow: "New season",
              heading: "Built for the long way round.",
              text: "Double-wall insulated bottles that keep water cold for 24 hours, wherever the day goes.",
              button_label: "Shop bottles",
              button_link: "/collections/bottles",
              position: "bottom-left",
              overlay: 30,
            },
          },
          {
            id: "slide-kitchen",
            type: "slide",
            settings: {
              image: "/sample/lifestyle/hero-kitchen.webp",
              image_alt: "A coffee cup and bottle on a sunlit kitchen bench",
              eyebrow: "Cups & Tumblers",
              heading: "Your morning, kept warm.",
              text: "Leak-resistant cups for the commute, the desk and everything in between.",
              button_label: "Shop cups",
              button_link: "/collections/cups-tumblers",
              position: "bottom-left",
              overlay: 30,
            },
          },
        ],
      },
      {
        id: "bestsellers",
        type: "featured-collection",
        settings: { eyebrow: "Bestsellers", heading: "Everyday favourites", products_to_show: 4, columns: 4, padding_top: 96 },
      },
      {
        id: "categories",
        type: "collection-list",
        settings: { eyebrow: "Collections", heading: "Shop by category", columns: 2, padding_top: 32, padding_bottom: 96 },
        blocks: catalog.collections.map((c) => ({ id: `collection-${c.handle}`, type: "collection", settings: { collection: c.handle } })),
      },
      {
        id: "story",
        type: "image-with-text",
        settings: {
          image: "/sample/lifestyle/coffee-commute.webp",
          image_alt: "Someone carrying a coffee cup on the way to work",
          eyebrow: "Our story",
          heading: "Fewer, better things.",
          text: `${store} makes a small range of insulated bottles and cups, designed to be refilled thousands of times. No gimmicks, just steel, good seals and colours you'll keep reaching for.`,
          button_label: "About us",
          button_link: "/pages/about-us",
          color_scheme: "scheme-2",
          padding_top: 96,
          padding_bottom: 96,
        },
      },
      {
        id: "promise",
        type: "multicolumn",
        settings: { eyebrow: `Why ${store}`, heading: "Made to be refilled.", columns: 3, padding_top: 96, padding_bottom: 48 },
        blocks: [
          { id: "column-cold", type: "column", settings: { number: "01", title: "Cold for 24 hours", text: "Double-wall vacuum insulation keeps drinks cold all day and hot for 12 hours." } },
          { id: "column-seal", type: "column", settings: { number: "02", title: "Leak-proof lids", text: "Silicone-sealed caps you can throw in a bag without a second thought." } },
          { id: "column-last", type: "column", settings: { number: "03", title: "Built to last", text: "18/8 stainless steel and a powder-coat finish that shrugs off knocks." } },
        ],
      },
      {
        id: "commute",
        type: "featured-collection",
        settings: { eyebrow: "Cups & Tumblers", heading: "For the commute", collection: "cups-tumblers", products_to_show: 4, columns: 4, padding_top: 48, padding_bottom: 96 },
      },
      {
        id: "outside",
        type: "image-banner",
        settings: {
          image: "/sample/lifestyle/picnic.webp",
          image_alt: "Bottles and cups on a picnic blanket in the park",
          eyebrow: "Weekend ready",
          heading: "Take it outside.",
          text: "Sized for packs, picnics and long afternoons.",
          button_label: "Shop all",
          button_link: "/collections/all",
          height: "large",
          overlay: 25,
        },
      },
      {
        id: "reviews",
        type: "testimonials",
        settings: { eyebrow: "Reviews", heading: "Loved on every commute", use_reviews: true, max: 3, padding_top: 96, padding_bottom: 96 },
        blocks: [
          { id: "review-1", type: "testimonial", settings: { quote: "Ice was still rattling around at the end of a full day at the beach. I've stopped buying bottled water.", author: "Maya R.", detail: "Trail Bottle 1L", rating: 5 } },
          { id: "review-2", type: "testimonial", settings: { quote: "The commuter cup fits my car's cup holder and hasn't leaked once in my bag. Coffee stays hot through my whole train ride.", author: "Tom H.", detail: "Commuter Cup", rating: 5 } },
          { id: "review-3", type: "testimonial", settings: { quote: "Beautiful colours and the finish still looks new after months of daily use. Bought a second one for my partner.", author: "Priya S.", detail: "Everyday Bottle", rating: 5 } },
        ],
      },
      {
        id: "faq",
        type: "faq",
        settings: { eyebrow: "Support", heading: "Questions, answered", color_scheme: "scheme-2", padding_top: 96, padding_bottom: 96 },
        blocks: [
          { id: "q-dishwasher", type: "question", settings: { question: "Are your bottles dishwasher safe?", answer: "Lids are top-rack dishwasher safe. We recommend hand-washing the bottles to keep the finish looking new." } },
          { id: "q-cold", type: "question", settings: { question: "How long do drinks stay cold?", answer: "Up to 24 hours cold and 12 hours hot, depending on the size and how often it's opened." } },
          { id: "q-shipping", type: "question", settings: { question: "Do you ship internationally?", answer: "Yes. Rates are calculated at checkout." } },
          { id: "q-returns", type: "question", settings: { question: "Can I return an item?", answer: "Yes, within 30 days of delivery. See our [refund policy](/policies/refund-policy) for details." } },
        ],
      },
      {
        id: "signup",
        type: "newsletter",
        settings: { eyebrow: "Newsletter", heading: "Join the refill club", text: "New colours, restocks and 10% off your first order." },
      },
    ),
    product: template(
      {
        id: "main",
        type: "main-product",
        blocks: [
          { id: "vendor", type: "vendor" },
          { id: "title", type: "title" },
          { id: "rating", type: "rating" },
          { id: "price", type: "price", settings: { show_tax_note: true } },
          { id: "variant-picker", type: "variant_picker" },
          { id: "quantity", type: "quantity" },
          { id: "buy-buttons", type: "buy_buttons" },
          { id: "description", type: "description" },
          { id: "tab-care", type: "collapsible_tab", settings: { heading: "Materials & care", source: "custom", content: "18/8 stainless steel body with a powder-coat finish. Lids are top-rack dishwasher safe; hand-wash the bottle to keep the finish looking new." } },
          { id: "tab-shipping", type: "collapsible_tab", settings: { heading: "Shipping", source: "shipping-policy" } },
          { id: "tab-returns", type: "collapsible_tab", settings: { heading: "Returns", source: "refund-policy" } },
        ],
      },
      { id: "reviews", type: "product-reviews" },
      { id: "related", type: "related-products", settings: { heading: "You may also like" } },
      { id: "recently-viewed", type: "recently-viewed" },
    ),
    collection: template({ id: "main", type: "main-collection" }, { id: "recently-viewed", type: "recently-viewed" }),
    collections: template({ id: "main", type: "main-collections" }),
    page: template({ id: "main", type: "main-page" }),
    cart: template({ id: "main", type: "main-cart" }, youMayAlsoLike),
    search: template({ id: "main", type: "main-search" }),
    "404": template({ id: "main", type: "main-404" }, youMayAlsoLike),
    password: template({ id: "main", type: "main-password", settings: { image: "/sample/lifestyle/hero-outdoors.webp" } }),
  },
};
