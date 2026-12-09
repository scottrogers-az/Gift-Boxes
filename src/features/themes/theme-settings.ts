import catalog from "@/config/sample-store/catalog.json";
import { FONT_OPTIONS } from "./font-options";
import type { SettingDef, SettingOption, SettingValue, SettingValues } from "./types";

const palette = catalog.store.palette;

export const COLOR_SCHEMES = [
  {
    id: "scheme-1",
    name: "Main",
    colors: { background: palette.background, foreground: palette.charcoal, accent: palette.terracotta, button: palette.charcoal, button_text: palette.background },
  },
  {
    id: "scheme-2",
    name: "Alternate",
    colors: { background: "#EAE2D4", foreground: "#2F3031", accent: palette.terracotta, button: "#2F3031", button_text: "#F4F2EE" },
  },
  {
    id: "scheme-3",
    name: "Highlight",
    colors: { background: palette.sage, foreground: "#1F2421", accent: palette.white, button: "#1F2421", button_text: palette.white },
  },
  {
    id: "scheme-4",
    name: "Dark",
    colors: { background: "#2C2D2E", foreground: palette.white, accent: palette.sand, button: palette.white, button_text: "#2C2D2E" },
  },
  {
    id: "scheme-5",
    name: "Accent",
    colors: { background: palette.terracotta, foreground: "#FFF8F2", accent: palette.sand, button: "#FFF8F2", button_text: "#3A2A22" },
  },
] as const;

export type ColorSchemeId = (typeof COLOR_SCHEMES)[number]["id"];

export const COLOR_SCHEME_OPTIONS: SettingOption[] = COLOR_SCHEMES.map((s, i) => ({
  value: s.id,
  label: `Scheme ${i + 1} · ${s.name}`,
}));

export const COLOR_ROLES = [
  ["background", "Background"],
  ["foreground", "Text"],
  ["accent", "Accent"],
  ["button", "Button"],
  ["button_text", "Button label"],
] as const;

export type ColorRole = (typeof COLOR_ROLES)[number][0];

export function schemeColorKey(schemeId: string, role: ColorRole): string {
  return `${schemeId.replace("-", "_")}_${role}`;
}

function colorSchemeSettings(): SettingDef[] {
  return COLOR_SCHEMES.flatMap((scheme, i) => [
    { type: "header" as const, id: `${scheme.id}_header`, label: `Scheme ${i + 1} · ${scheme.name}` },
    ...COLOR_ROLES.map(([role, label]) => ({
      type: "color" as const,
      id: schemeColorKey(scheme.id, role),
      label,
      default: scheme.colors[role],
    })),
  ]);
}

export interface ThemeSettingsGroup {
  id: string;
  name: string;
  settings: SettingDef[];
}

export const THEME_SETTINGS_SCHEMA: ThemeSettingsGroup[] = [
  {
    id: "logo",
    name: "Logo and favicon",
    settings: [
      { type: "image", id: "logo", label: "Logo", info: "Leave empty to show the store name." },
      { type: "range", id: "logo_width", label: "Logo width", min: 60, max: 260, step: 10, unit: "px", default: 120 },
      { type: "image", id: "favicon", label: "Favicon", info: "Square image, at least 32 × 32px." },
    ],
  },
  { id: "colors", name: "Colors", settings: colorSchemeSettings() },
  {
    id: "typography",
    name: "Typography",
    settings: [
      { type: "font", id: "heading_font", label: "Headings", default: "fraunces" },
      { type: "font", id: "body_font", label: "Body", default: "manrope" },
      { type: "range", id: "base_font_size", label: "Base font size", min: 14, max: 19, step: 1, unit: "px", default: 16 },
      { type: "range", id: "heading_scale", label: "Heading scale", min: 80, max: 130, step: 5, unit: "%", default: 100 },
    ],
  },
  {
    id: "layout",
    name: "Layout",
    settings: [
      { type: "range", id: "page_width", label: "Page width", min: 1000, max: 1800, step: 50, unit: "px", default: 1400 },
      { type: "range", id: "section_spacing", label: "Space between sections", min: 0, max: 120, step: 8, unit: "px", default: 0 },
    ],
  },
  {
    id: "buttons",
    name: "Buttons",
    settings: [
      { type: "range", id: "button_radius", label: "Corner radius", min: 0, max: 40, step: 2, unit: "px", default: 40 },
      {
        type: "select",
        id: "button_case",
        label: "Label style",
        options: [
          { value: "normal", label: "Sentence case" },
          { value: "uppercase", label: "Uppercase" },
        ],
        default: "normal",
      },
    ],
  },
  {
    id: "cards",
    name: "Product cards",
    settings: [
      {
        type: "select",
        id: "card_style",
        label: "Style",
        options: [
          { value: "standard", label: "Standard" },
          { value: "card", label: "Card" },
        ],
        default: "standard",
      },
      {
        type: "select",
        id: "card_image_ratio",
        label: "Image ratio",
        options: [
          { value: "portrait", label: "Portrait" },
          { value: "square", label: "Square" },
        ],
        default: "portrait",
      },
      { type: "checkbox", id: "card_hover_image", label: "Show second image on hover", default: true },
      { type: "checkbox", id: "card_swatches", label: "Show colour swatches", default: true },
      { type: "checkbox", id: "card_quick_add", label: "Enable quick add", default: true },
    ],
  },
  {
    id: "cart",
    name: "Cart",
    settings: [
      {
        type: "select",
        id: "cart_type",
        label: "Cart type",
        options: [
          { value: "drawer", label: "Drawer" },
          { value: "page", label: "Page" },
        ],
        default: "drawer",
      },
    ],
  },
  {
    id: "social",
    name: "Social media",
    settings: [
      { type: "url", id: "social_instagram", label: "Instagram", placeholder: "https://instagram.com/…", default: "https://instagram.com" },
      { type: "url", id: "social_tiktok", label: "TikTok", placeholder: "https://tiktok.com/@…", default: "https://tiktok.com" },
      { type: "url", id: "social_facebook", label: "Facebook", placeholder: "https://facebook.com/…" },
      { type: "url", id: "social_pinterest", label: "Pinterest", placeholder: "https://pinterest.com/…" },
      { type: "url", id: "social_youtube", label: "YouTube", placeholder: "https://youtube.com/…" },
      { type: "url", id: "social_x", label: "X (Twitter)", placeholder: "https://x.com/…" },
    ],
  },
];

export const THEME_SETTING_DEFS: SettingDef[] = THEME_SETTINGS_SCHEMA.flatMap((g) => g.settings);

export const SOCIAL_KEYS = [
  ["social_instagram", "Instagram"],
  ["social_tiktok", "TikTok"],
  ["social_facebook", "Facebook"],
  ["social_pinterest", "Pinterest"],
  ["social_youtube", "YouTube"],
  ["social_x", "X"],
] as const;

export { FONT_OPTIONS };

export function settingDefault(def: SettingDef): SettingValue {
  if (def.type === "header") return null;
  if (def.type === "checkbox" || def.type === "range") return def.default;
  return def.default ?? "";
}

export function defaultValues(defs: SettingDef[]): SettingValues {
  const out: SettingValues = {};
  for (const def of defs) {
    if (def.type !== "header") out[def.id] = settingDefault(def);
  }
  return out;
}
