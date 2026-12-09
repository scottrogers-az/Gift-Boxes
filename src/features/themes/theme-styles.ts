import { fontStack, type FontKey } from "./font-options";
import {
  COLOR_ROLES,
  COLOR_SCHEMES,
  THEME_SETTING_DEFS,
  defaultValues,
  schemeColorKey,
} from "./theme-settings";
import type { SettingValue, SettingValues } from "./types";

type SchemeColors = [
  background: string,
  foreground: string,
  accent: string,
  button: string,
  buttonText: string,
];

interface StyleSpec {
  id: string;
  name: string;
  description: string;
  /** Scheme 1 to 5, in COLOR_SCHEMES order. */
  schemes: [
    SchemeColors,
    SchemeColors,
    SchemeColors,
    SchemeColors,
    SchemeColors,
  ];
  headingFont: FontKey;
  bodyFont: FontKey;
  baseFontSize: number;
  headingScale: number;
  pageWidth: number;
  sectionSpacing: number;
  buttonRadius: number;
  buttonCase: "normal" | "uppercase";
  cardStyle: "standard" | "card";
  cardImageRatio: "portrait" | "square";
}

/** The settings a style owns. Logo, social links, cart type and the card toggles are never changed. */
export const STYLE_KEYS: string[] = [
  ...COLOR_SCHEMES.flatMap((s) =>
    COLOR_ROLES.map(([role]) => schemeColorKey(s.id, role))
  ),
  "heading_font",
  "body_font",
  "base_font_size",
  "heading_scale",
  "page_width",
  "section_spacing",
  "button_radius",
  "button_case",
  "card_style",
  "card_image_ratio",
];

const SPECS: StyleSpec[] = [
  {
    id: "classic",
    name: "Classic",
    description: "Clean white, crisp type, subtle corners",
    schemes: [
      ["#FFFFFF", "#121212", "#334FB4", "#121212", "#FFFFFF"],
      ["#F3F3F3", "#121212", "#334FB4", "#121212", "#FFFFFF"],
      ["#E8EEF7", "#13203A", "#334FB4", "#13203A", "#FFFFFF"],
      ["#121212", "#FFFFFF", "#9DB2FF", "#FFFFFF", "#121212"],
      ["#334FB4", "#FFFFFF", "#FFFFFF", "#FFFFFF", "#1E2F6B"],
    ],
    headingFont: "work-sans",
    bodyFont: "dm-sans",
    baseFontSize: 16,
    headingScale: 95,
    pageWidth: 1200,
    sectionSpacing: 0,
    buttonRadius: 4,
    buttonCase: "normal",
    cardStyle: "standard",
    cardImageRatio: "square",
  },
  {
    id: "bold",
    name: "Bold",
    description: "Loud colour, big headlines, sharp edges",
    schemes: [
      ["#FAFAF7", "#0A0A0A", "#FF4F1F", "#0A0A0A", "#FAFAF7"],
      ["#FFE14D", "#0A0A0A", "#FF4F1F", "#0A0A0A", "#FFE14D"],
      ["#DDF4E4", "#0A0A0A", "#FF4F1F", "#0A0A0A", "#FFFFFF"],
      ["#0A0A0A", "#FAFAF7", "#FFE14D", "#FFE14D", "#0A0A0A"],
      ["#FF4F1F", "#0A0A0A", "#FFE14D", "#0A0A0A", "#FFFFFF"],
    ],
    headingFont: "bricolage",
    bodyFont: "figtree",
    baseFontSize: 16,
    headingScale: 120,
    pageWidth: 1500,
    sectionSpacing: 0,
    buttonRadius: 0,
    buttonCase: "uppercase",
    cardStyle: "card",
    cardImageRatio: "portrait",
  },
  {
    id: "luxe",
    name: "Luxe",
    description: "Ivory and gold, elegant serif, quiet luxury",
    schemes: [
      ["#F7F3EC", "#1C1A17", "#A8875A", "#1C1A17", "#F7F3EC"],
      ["#EFE7DA", "#1C1A17", "#A8875A", "#1C1A17", "#F7F3EC"],
      ["#DCD5C8", "#1C1A17", "#7A6243", "#1C1A17", "#F7F3EC"],
      ["#1C1A17", "#F3EDE3", "#C9A96E", "#F3EDE3", "#1C1A17"],
      ["#5B4636", "#F7F3EC", "#C9A96E", "#F7F3EC", "#2B211A"],
    ],
    headingFont: "cormorant",
    bodyFont: "work-sans",
    baseFontSize: 15,
    headingScale: 115,
    pageWidth: 1300,
    sectionSpacing: 16,
    buttonRadius: 0,
    buttonCase: "uppercase",
    cardStyle: "standard",
    cardImageRatio: "portrait",
  },
];

export interface ThemeStyle {
  id: string;
  name: string;
  description: string;
  values: SettingValues;
  preview: {
    background: string;
    foreground: string;
    accent: string;
    button: string;
    buttonText: string;
    headingFont: string;
    bodyFont: string;
    buttonRadius: number;
  };
}

function fromSpec(spec: StyleSpec): ThemeStyle {
  const values: SettingValues = {
    heading_font: spec.headingFont,
    body_font: spec.bodyFont,
    base_font_size: spec.baseFontSize,
    heading_scale: spec.headingScale,
    page_width: spec.pageWidth,
    section_spacing: spec.sectionSpacing,
    button_radius: spec.buttonRadius,
    button_case: spec.buttonCase,
    card_style: spec.cardStyle,
    card_image_ratio: spec.cardImageRatio,
  };
  COLOR_SCHEMES.forEach((scheme, i) => {
    COLOR_ROLES.forEach(([role], j) => {
      values[schemeColorKey(scheme.id, role)] = spec.schemes[i][j];
    });
  });
  return withPreview(spec.id, spec.name, spec.description, values);
}

function withPreview(
  id: string,
  name: string,
  description: string,
  values: SettingValues
): ThemeStyle {
  const text = (key: string) => String(values[key] ?? "");
  return {
    id,
    name,
    description,
    values,
    preview: {
      background: text(schemeColorKey("scheme-1", "background")),
      foreground: text(schemeColorKey("scheme-1", "foreground")),
      accent: text(schemeColorKey("scheme-1", "accent")),
      button: text(schemeColorKey("scheme-1", "button")),
      buttonText: text(schemeColorKey("scheme-1", "button_text")),
      headingFont: fontStack(values.heading_font, "fraunces"),
      bodyFont: fontStack(values.body_font, "manrope"),
      buttonRadius: Number(values.button_radius) || 0,
    },
  };
}

const defaults = defaultValues(THEME_SETTING_DEFS);
const meridian = withPreview(
  "meridian",
  "Meridian",
  "Warm neutrals, editorial serif, soft pill buttons",
  Object.fromEntries(STYLE_KEYS.map((k) => [k, defaults[k]]))
);

// Meridian is built from the theme defaults, so a fresh store already matches it.
export const THEME_STYLES: ThemeStyle[] = [meridian, ...SPECS.map(fromSpec)];

function same(
  a: SettingValue | undefined,
  b: SettingValue | undefined
): boolean {
  return typeof a === "string" && typeof b === "string"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}

/** The style the settings currently match exactly, or null once anything it owns was changed by hand. */
export function activeThemeStyle(
  settings: SettingValues,
  styles: ThemeStyle[]
): string | null {
  return (
    styles.find((s) => STYLE_KEYS.every((k) => same(settings[k], s.values[k])))
      ?.id ?? null
  );
}
