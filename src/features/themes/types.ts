import type { IsoDateTime } from "@/features/shared/types";

export type SettingValue = string | number | boolean | null;
export type SettingValues = Record<string, SettingValue>;

export interface ThemeBlock {
  id: string;
  type: string;
  settings: SettingValues;
  disabled?: boolean;
}

export interface ThemeSection {
  id: string;
  type: string;
  settings: SettingValues;
  blocks: ThemeBlock[];
  disabled?: boolean;
}

export const TEMPLATE_NAMES = [
  "index",
  "product",
  "collection",
  "collections",
  "page",
  "cart",
  "search",
  "404",
  "password",
] as const;

export type ThemeTemplateName = (typeof TEMPLATE_NAMES)[number];

export const SECTION_GROUPS = ["header", "footer"] as const;
export type SectionGroupName = (typeof SECTION_GROUPS)[number];

/** Online Store 2.0 JSON template: sections plus their render order (section ids). */
export interface ThemeTemplate {
  sections: ThemeSection[];
  order: string[];
}

export interface Theme {
  id: string;
  name: string;
  role: "main" | "unpublished";
  settings: SettingValues;
  templates: Record<ThemeTemplateName, ThemeTemplate>;
  groups: Record<SectionGroupName, ThemeTemplate>;
  updatedAt: IsoDateTime | null;
}

export interface SettingOption {
  value: string;
  label: string;
}

interface SettingBase {
  id: string;
  label: string;
  info?: string;
}

export type SettingDef =
  | (SettingBase & { type: "text" | "url"; default?: string; placeholder?: string })
  | (SettingBase & { type: "textarea" | "richtext"; default?: string })
  | (SettingBase & { type: "image"; default?: string })
  | (SettingBase & { type: "color"; default: string })
  | (SettingBase & { type: "color_scheme"; default?: string })
  | (SettingBase & { type: "font"; default: string })
  | (SettingBase & { type: "select"; options: SettingOption[]; default: string })
  | (SettingBase & {
      type: "range";
      min: number;
      max: number;
      step?: number;
      unit?: string;
      default: number;
    })
  | (SettingBase & { type: "checkbox"; default: boolean })
  | (SettingBase & { type: "collection" | "product" | "menu"; default?: string })
  | { type: "header"; id: string; label: string; info?: string };

export interface BlockDef {
  type: string;
  name: string;
  settings: SettingDef[];
  /** Max blocks of this type per section. */
  limit?: number;
}

export interface SectionPreset {
  name: string;
  settings?: SettingValues;
  blocks?: { type: string; settings?: SettingValues }[];
}

export interface SectionSchema {
  type: string;
  name: string;
  settings: SettingDef[];
  blocks?: BlockDef[];
  maxBlocks?: number;
  presets: SectionPreset[];
  /** Templates the section can be added to; omitted = every template except password. */
  templates?: ThemeTemplateName[];
  /** Section groups the section can be added to instead of templates. */
  groups?: SectionGroupName[];
  /** Main template sections cannot be removed or added twice. */
  main?: boolean;
}
