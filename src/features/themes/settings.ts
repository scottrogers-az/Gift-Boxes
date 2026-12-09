import { isSafeHref } from "@/features/content/markdown";
import { FONT_FAMILIES } from "./font-options";
import { COLOR_SCHEMES, settingDefault } from "./theme-settings";
import type { SettingDef, SettingValue, SettingValues } from "./types";

const TEXT_LIMITS: Partial<Record<SettingDef["type"], number>> = {
  text: 300,
  url: 2000,
  textarea: 4000,
  richtext: 10000,
  image: 2000,
  collection: 200,
  product: 200,
  menu: 200,
};

function isImageSrc(value: string): boolean {
  return /^\/(?![/\\])/.test(value) || /^https:\/\//i.test(value);
}

/** Coerces one stored value to its setting type; invalid values fall back to the default. */
function coerceSetting(def: SettingDef, value: unknown): SettingValue {
  if (def.type === "header") return null;
  const fallback = settingDefault(def);
  switch (def.type) {
    case "checkbox":
      return typeof value === "boolean" ? value : fallback;
    case "range": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(def.max, Math.max(def.min, n));
    }
    case "select":
      return def.options.some((o) => o.value === value) ? (value as string) : fallback;
    case "color":
      return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
    case "color_scheme":
      return COLOR_SCHEMES.some((s) => s.id === value) ? (value as string) : fallback || "scheme-1";
    case "font":
      return typeof value === "string" && Object.hasOwn(FONT_FAMILIES, value) ? value : fallback;
    default: {
      if (typeof value !== "string") return fallback;
      const text = value.slice(0, TEXT_LIMITS[def.type] ?? 300);
      if (def.type === "url" && text && !isSafeHref(text.trim())) return "";
      if (def.type === "image" && text && !isImageSrc(text.trim())) return "";
      return def.type === "textarea" || def.type === "richtext" ? text : text.trim();
    }
  }
}

export function resolveSettings(defs: SettingDef[], values: unknown): SettingValues {
  const raw = values && typeof values === "object" ? (values as Record<string, unknown>) : {};
  const out: SettingValues = {};
  for (const def of defs) {
    if (def.type === "header") continue;
    out[def.id] = coerceSetting(def, raw[def.id]);
  }
  return out;
}

export function settingText(values: SettingValues, key: string): string {
  const v = values[key];
  return typeof v === "string" ? v : v === null || v === undefined ? "" : String(v);
}

export function settingNumber(values: SettingValues, key: string, fallback = 0): number {
  const v = values[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export function settingBool(values: SettingValues, key: string): boolean {
  return values[key] === true;
}
