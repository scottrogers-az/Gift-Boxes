import type { SettingDef, SettingValues } from "@/features/themes/types";
import type { EmailBlock, EmailBlockType } from "@/features/email/types";

export interface EmailBlockSchema {
  type: EmailBlockType;
  name: string;
  settings: SettingDef[];
  /** At most one per email. */
  unique?: boolean;
  /** Always present and always last; can't be removed (address + unsubscribe are required by law). */
  locked?: boolean;
}

const ALIGN = {
  type: "select" as const,
  id: "align",
  label: "Alignment",
  options: [
    { value: "left", label: "Left" },
    { value: "center", label: "Center" },
  ],
  default: "center",
};

const EMAIL_FONTS = [
  { value: "sans", label: "Sans serif (Helvetica, Arial)" },
  { value: "serif", label: "Serif (Georgia)" },
  { value: "system", label: "System UI" },
];

/** Brand settings for the whole email. */
export const DESIGN_SETTINGS: SettingDef[] = [
  { type: "color", id: "background", label: "Background", default: "#F4F2EE" },
  { type: "color", id: "content_background", label: "Content background", default: "#FFFFFF" },
  { type: "color", id: "text", label: "Text", default: "#2F3031" },
  { type: "color", id: "accent", label: "Links", default: "#B5654A" },
  { type: "color", id: "button", label: "Buttons", default: "#2F3031" },
  { type: "color", id: "button_text", label: "Button text", default: "#FFFFFF" },
  { type: "select", id: "font", label: "Font", options: EMAIL_FONTS, default: "sans" },
];

export const EMAIL_BLOCKS: Record<EmailBlockType, EmailBlockSchema> = {
  header: {
    type: "header",
    name: "Logo",
    unique: true,
    settings: [
      { type: "image", id: "logo", label: "Logo", info: "Leave empty to use your theme logo, or the store name." },
      { type: "range", id: "logo_width", label: "Logo width", min: 60, max: 300, step: 10, unit: "px", default: 140 },
      ALIGN,
    ],
  },
  heading: {
    type: "heading",
    name: "Heading",
    settings: [
      { type: "text", id: "text", label: "Heading", default: "A headline for your email" },
      {
        type: "select",
        id: "size",
        label: "Size",
        options: [
          { value: "large", label: "Large" },
          { value: "medium", label: "Medium" },
          { value: "small", label: "Small" },
        ],
        default: "large",
      },
      ALIGN,
    ],
  },
  text: {
    type: "text",
    name: "Text",
    settings: [
      {
        type: "richtext",
        id: "text",
        label: "Text",
        info: "Markdown: **bold**, *italic*, [link](https://…). Personalise with {{first_name}} or {{first_name | there}}.",
        default: "Hi {{first_name | there}}, write your message here.",
      },
      { ...ALIGN, default: "left" },
    ],
  },
  image: {
    type: "image",
    name: "Image",
    settings: [
      { type: "image", id: "image", label: "Image" },
      { type: "text", id: "alt", label: "Alt text", info: "Describes the image for people who can't see it." },
      { type: "url", id: "link", label: "Link (optional)" },
      { type: "checkbox", id: "full_width", label: "Full width (no side padding)", default: false },
    ],
  },
  button: {
    type: "button",
    name: "Button",
    settings: [
      { type: "text", id: "label", label: "Label", default: "Shop now" },
      { type: "url", id: "link", label: "Link", default: "/collections/all" },
      ALIGN,
    ],
  },
  products: {
    type: "products",
    name: "Products",
    settings: [
      {
        type: "select",
        id: "source",
        label: "Products",
        options: [
          { value: "best_sellers", label: "Best sellers (filled in when it sends)" },
          { value: "collection", label: "From a collection (filled in when it sends)" },
          { value: "manual", label: "Pick products" },
        ],
        default: "best_sellers",
      },
      { type: "collection", id: "collection", label: "Collection" },
      { type: "product", id: "product_1", label: "Product 1" },
      { type: "product", id: "product_2", label: "Product 2" },
      { type: "product", id: "product_3", label: "Product 3" },
      { type: "product", id: "product_4", label: "Product 4" },
      { type: "range", id: "count", label: "How many", min: 1, max: 4, step: 1, default: 2 },
      {
        type: "select",
        id: "columns",
        label: "Layout",
        options: [
          { value: "2", label: "Two columns" },
          { value: "1", label: "One column" },
        ],
        default: "2",
      },
      { type: "checkbox", id: "show_price", label: "Show prices", default: true },
      { type: "text", id: "button_label", label: "Button label", default: "Shop now" },
    ],
  },
  discount: {
    type: "discount",
    name: "Discount code",
    settings: [
      { type: "text", id: "code", label: "Discount code", info: "Create the code in Discounts first." },
      { type: "text", id: "title", label: "Title", default: "Your exclusive code" },
      { type: "text", id: "button_label", label: "Button label", default: "Apply at checkout" },
    ],
  },
  divider: {
    type: "divider",
    name: "Divider",
    settings: [{ type: "color", id: "color", label: "Color", default: "#E5E1DA" }],
  },
  spacer: {
    type: "spacer",
    name: "Spacer",
    settings: [{ type: "range", id: "height", label: "Height", min: 8, max: 96, step: 8, unit: "px", default: 24 }],
  },
  social: {
    type: "social",
    name: "Social links",
    unique: true,
    settings: [{ type: "header", id: "social_info", label: "Uses the social links in your theme settings." }],
  },
  cart: {
    type: "cart",
    name: "Cart items",
    unique: true,
    settings: [
      { type: "header", id: "cart_info", label: "Shows the shopper's cart, in abandoned checkout emails only." },
      { type: "text", id: "button_label", label: "Button label", default: "Return to your cart" },
    ],
  },
  footer: {
    type: "footer",
    name: "Footer",
    unique: true,
    locked: true,
    settings: [
      {
        type: "textarea",
        id: "note",
        label: "Note",
        default: "You're receiving this email because you subscribed to updates from {{shop_name}}.",
      },
      {
        type: "header",
        id: "footer_info",
        label: "Your postal address and the unsubscribe link are always added (Settings → Marketing email).",
      },
    ],
  },
};

/** Types the editor's "Add block" menu offers. */
export const ADDABLE_BLOCK_TYPES = (Object.keys(EMAIL_BLOCKS) as EmailBlockType[]).filter((t) => !EMAIL_BLOCKS[t].locked);

export function blockDefaults(type: EmailBlockType): SettingValues {
  const values: SettingValues = {};
  for (const def of EMAIL_BLOCKS[type].settings) {
    if (def.type !== "header" && "default" in def && def.default !== undefined) values[def.id] = def.default;
  }
  return values;
}

function newBlockId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function newBlock(type: EmailBlockType, settings: SettingValues = {}, placeholders?: string[]): EmailBlock {
  return { id: newBlockId(), type, settings: { ...blockDefaults(type), ...settings }, ...(placeholders?.length ? { placeholders } : {}) };
}
