import type { SettingOption } from "./types";

/** Theme font choices; each maps to a CSS variable registered by `fonts.ts`. */
export const FONT_FAMILIES = {
  manrope: { label: "Manrope", variable: "--font-manrope", fallback: "ui-sans-serif, system-ui, sans-serif" },
  "dm-sans": { label: "DM Sans", variable: "--font-dm-sans", fallback: "ui-sans-serif, system-ui, sans-serif" },
  figtree: { label: "Figtree", variable: "--font-figtree", fallback: "ui-sans-serif, system-ui, sans-serif" },
  "work-sans": { label: "Work Sans", variable: "--font-work-sans", fallback: "ui-sans-serif, system-ui, sans-serif" },
  fraunces: { label: "Fraunces", variable: "--font-fraunces", fallback: "ui-serif, Georgia, serif" },
  "instrument-serif": {
    label: "Instrument Serif",
    variable: "--font-instrument-serif",
    fallback: "ui-serif, Georgia, serif",
  },
  cormorant: { label: "Cormorant Garamond", variable: "--font-cormorant", fallback: "ui-serif, Georgia, serif" },
  bricolage: {
    label: "Bricolage Grotesque",
    variable: "--font-bricolage",
    fallback: "ui-sans-serif, system-ui, sans-serif",
  },
} as const;

export type FontKey = keyof typeof FONT_FAMILIES;

export const FONT_OPTIONS: SettingOption[] = Object.entries(FONT_FAMILIES).map(([value, f]) => ({
  value,
  label: f.label,
}));

export function fontStack(key: unknown, fallbackKey: FontKey): string {
  const font = FONT_FAMILIES[(typeof key === "string" && Object.hasOwn(FONT_FAMILIES, key) ? key : fallbackKey) as FontKey];
  return `var(${font.variable}), ${font.fallback}`;
}
