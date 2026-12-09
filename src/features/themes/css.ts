import { fontStack } from "./font-options";
import { COLOR_SCHEMES, schemeColorKey } from "./theme-settings";
import { settingNumber, settingText } from "./settings";
import type { SettingValues } from "./types";

export function schemeClass(schemeId: unknown): string {
  return typeof schemeId === "string" && COLOR_SCHEMES.some((s) => s.id === schemeId) ? schemeId : "scheme-1";
}

function schemeVars(settings: SettingValues, schemeId: string): string {
  const color = (role: Parameters<typeof schemeColorKey>[1]) => settingText(settings, schemeColorKey(schemeId, role));
  const bg = color("background");
  const fg = color("foreground");
  return [
    `--background:${bg}`,
    `--foreground:${fg}`,
    `--card:${bg}`,
    `--card-foreground:${fg}`,
    `--popover:${bg}`,
    `--popover-foreground:${fg}`,
    `--primary:${color("button")}`,
    `--primary-foreground:${color("button_text")}`,
    `--secondary:color-mix(in oklab, ${fg} 7%, ${bg})`,
    `--secondary-foreground:${fg}`,
    `--muted:color-mix(in oklab, ${fg} 6%, ${bg})`,
    `--muted-foreground:color-mix(in oklab, ${fg} 66%, ${bg})`,
    `--accent:color-mix(in oklab, ${fg} 8%, ${bg})`,
    `--accent-foreground:${fg}`,
    `--border:color-mix(in oklab, ${fg} 14%, ${bg})`,
    `--input:color-mix(in oklab, ${fg} 24%, ${bg})`,
    `--ring:${color("accent")}`,
    `--scheme-accent:${color("accent")}`,
    "background-color:var(--background)",
    "color:var(--foreground)",
  ].join(";");
}

/**
 * Theme settings as CSS. Every value was validated by `resolveSettings` (hex colours,
 * clamped numbers, known fonts), so the string is safe to inline in a style tag.
 * `body:has([data-meridian])` carries scheme 1 so portalled drawers and dialogs match.
 */
export function themeStylesheet(settings: SettingValues): string {
  const root = [
    `--font-heading:${fontStack(settings.heading_font, "fraunces")}`,
    `--font-body:${fontStack(settings.body_font, "manrope")}`,
    `--font-sans:var(--font-body)`,
    `--base-font-size:${settingNumber(settings, "base_font_size", 16)}px`,
    `--heading-scale:${settingNumber(settings, "heading_scale", 100) / 100}`,
    `--page-width:${settingNumber(settings, "page_width", 1400)}px`,
    `--section-spacing:${settingNumber(settings, "section_spacing", 0)}px`,
    `--button-radius:${settingNumber(settings, "button_radius", 40)}px`,
    `--button-case:${settingText(settings, "button_case") === "uppercase" ? "uppercase" : "none"}`,
    `--button-tracking:${settingText(settings, "button_case") === "uppercase" ? "0.08em" : "0"}`,
    `--logo-width:${settingNumber(settings, "logo_width", 120)}px`,
  ].join(";");
  const schemes = COLOR_SCHEMES.map(
    (s) => `[data-meridian] .${s.id},[data-meridian].${s.id}{${schemeVars(settings, s.id)}}`,
  ).join("\n");
  return `[data-meridian],body:has([data-meridian]){${root}}\nbody:has([data-meridian]){${schemeVars(settings, "scheme-1")}}\n${schemes}`;
}
