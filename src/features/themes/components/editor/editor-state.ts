import { newThemeId, sectionFromPreset } from "@/features/themes/normalize";
import { resolveSettings } from "@/features/themes/settings";
import type {
  BlockDef,
  SectionPreset,
  SectionSchema,
  SettingValue,
  Theme,
  ThemeSection,
  ThemeTemplate,
  ThemeTemplateName,
} from "@/features/themes/types";

export type Area = "header" | "template" | "footer";

export interface Selection {
  area: Area;
  sectionId: string;
  blockId?: string;
}

export function getArea(theme: Theme, area: Area, template: ThemeTemplateName): ThemeTemplate {
  return area === "template" ? theme.templates[template] : theme.groups[area];
}

function setArea(theme: Theme, area: Area, template: ThemeTemplateName, next: ThemeTemplate): Theme {
  const withOrder = { ...next, order: next.sections.map((s) => s.id) };
  return area === "template"
    ? { ...theme, templates: { ...theme.templates, [template]: withOrder } }
    : { ...theme, groups: { ...theme.groups, [area]: withOrder } };
}

type Ctx = { theme: Theme; area: Area; template: ThemeTemplateName };

function mapSections({ theme, area, template }: Ctx, fn: (sections: ThemeSection[]) => ThemeSection[]): Theme {
  const current = getArea(theme, area, template);
  return setArea(theme, area, template, { ...current, sections: fn(current.sections) });
}

export function updateSection(ctx: Ctx, sectionId: string, fn: (s: ThemeSection) => ThemeSection): Theme {
  return mapSections(ctx, (list) => list.map((s) => (s.id === sectionId ? fn(s) : s)));
}

export function setSectionSetting(ctx: Ctx, sectionId: string, key: string, value: SettingValue): Theme {
  return updateSection(ctx, sectionId, (s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
}

export function setBlockSetting(ctx: Ctx, sectionId: string, blockId: string, key: string, value: SettingValue): Theme {
  return updateSection(ctx, sectionId, (s) => ({
    ...s,
    blocks: s.blocks.map((b) => (b.id === blockId ? { ...b, settings: { ...b.settings, [key]: value } } : b)),
  }));
}

export function addSection(ctx: Ctx, schema: SectionSchema, preset: SectionPreset | undefined): { theme: Theme; id: string } {
  const id = `${schema.type}-${newThemeId()}`;
  const section = sectionFromPreset(schema, preset, id);
  return { theme: mapSections(ctx, (list) => [...list, section]), id };
}

export function removeSection(ctx: Ctx, sectionId: string): Theme {
  return mapSections(ctx, (list) => list.filter((s) => s.id !== sectionId));
}

export function moveSection(ctx: Ctx, from: number, to: number): Theme {
  return mapSections(ctx, (list) => {
    if (to < 0 || to >= list.length || from === to) return list;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  });
}

export function toggleSection(ctx: Ctx, sectionId: string): Theme {
  return updateSection(ctx, sectionId, (s) => {
    const { disabled, ...rest } = s;
    return disabled ? rest : { ...rest, disabled: true };
  });
}

export function addBlock(ctx: Ctx, sectionId: string, def: BlockDef): { theme: Theme; id: string } {
  const id = `${def.type}-${newThemeId()}`;
  const theme = updateSection(ctx, sectionId, (s) => ({
    ...s,
    blocks: [...s.blocks, { id, type: def.type, settings: resolveSettings(def.settings, {}) }],
  }));
  return { theme, id };
}

export function removeBlock(ctx: Ctx, sectionId: string, blockId: string): Theme {
  return updateSection(ctx, sectionId, (s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== blockId) }));
}

export function moveBlock(ctx: Ctx, sectionId: string, from: number, to: number): Theme {
  return updateSection(ctx, sectionId, (s) => {
    if (to < 0 || to >= s.blocks.length) return s;
    const blocks = [...s.blocks];
    const [moved] = blocks.splice(from, 1);
    blocks.splice(to, 0, moved);
    return { ...s, blocks };
  });
}

export function toggleBlock(ctx: Ctx, sectionId: string, blockId: string): Theme {
  return updateSection(ctx, sectionId, (s) => ({
    ...s,
    blocks: s.blocks.map((b) => {
      if (b.id !== blockId) return b;
      const { disabled, ...rest } = b;
      return disabled ? rest : { ...rest, disabled: true };
    }),
  }));
}

export function canAddBlock(schema: SectionSchema, section: ThemeSection, def: BlockDef): boolean {
  if (section.blocks.length >= (schema.maxBlocks ?? 16)) return false;
  return def.limit === undefined || section.blocks.filter((b) => b.type === def.type).length < def.limit;
}

export function templateForPath(path: string, home: string): ThemeTemplateName {
  const p = path.split("?")[0];
  if (p === home || p === "/") return "index";
  if (p.startsWith("/products/")) return "product";
  if (p === "/collections") return "collections";
  if (p.startsWith("/collections/")) return "collection";
  if (p.startsWith("/pages/") || p.startsWith("/policies")) return "page";
  if (p === "/cart") return "cart";
  if (p === "/search") return "search";
  if (p === "/password") return "password";
  return "index";
}

export function withPreviewParam(path: string): string {
  const url = new URL(path, "http://preview.local");
  url.searchParams.set("themePreview", "draft");
  return `${url.pathname}${url.search}`;
}

/** A short label for a section or block row, taken from its heading-like setting. */
export function rowSubtitle(settings: Record<string, SettingValue>): string {
  for (const key of ["heading", "title", "question", "text", "author", "collection", "label"]) {
    const v = settings[key];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 48);
  }
  return "";
}
