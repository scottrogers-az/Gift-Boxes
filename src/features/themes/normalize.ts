import { resolveSettings } from "./settings";
import { THEME_SETTING_DEFS } from "./theme-settings";
import {
  SECTION_GROUPS,
  TEMPLATE_NAMES,
  type SectionGroupName,
  type SectionPreset,
  type SectionSchema,
  type Theme,
  type ThemeBlock,
  type ThemeSection,
  type ThemeTemplate,
  type ThemeTemplateName,
} from "./types";

const MAX_SECTIONS = 25;
const DEFAULT_MAX_BLOCKS = 16;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

type Raw = Record<string, unknown>;
const asRecord = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function newThemeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export type Placement = { kind: "template"; name: ThemeTemplateName } | { kind: "group"; name: SectionGroupName };

/** Whether a section type may live in a template or section group. */
export function allowedIn(schema: SectionSchema, placement: Placement): boolean {
  if (placement.kind === "group") return schema.groups?.includes(placement.name) ?? false;
  if (schema.groups) return false;
  if (schema.templates) return schema.templates.includes(placement.name);
  return placement.name !== "password";
}

function uniqueId(raw: unknown, fallback: string, used: Set<string>): string {
  let id = typeof raw === "string" && ID_PATTERN.test(raw) ? raw : fallback;
  while (used.has(id)) id = `${fallback}-${newThemeId()}`;
  used.add(id);
  return id;
}

function normalizeBlocks(schema: SectionSchema, raw: unknown): ThemeBlock[] {
  const defs = schema.blocks ?? [];
  const used = new Set<string>();
  const perType = new Map<string, number>();
  const blocks: ThemeBlock[] = [];
  for (const [i, item] of asArray(raw).entries()) {
    const r = asRecord(item);
    const def = defs.find((d) => d.type === r.type);
    if (!def) continue;
    const count = perType.get(def.type) ?? 0;
    if (def.limit !== undefined && count >= def.limit) continue;
    if (blocks.length >= (schema.maxBlocks ?? DEFAULT_MAX_BLOCKS)) break;
    perType.set(def.type, count + 1);
    blocks.push({
      id: uniqueId(r.id, `${def.type}-${i + 1}`, used),
      type: def.type,
      settings: resolveSettings(def.settings, r.settings),
      ...(r.disabled === true ? { disabled: true } : {}),
    });
  }
  return blocks;
}

function normalizeSection(schema: SectionSchema, raw: unknown, id: string): ThemeSection {
  const r = asRecord(raw);
  return {
    id,
    type: schema.type,
    settings: resolveSettings(schema.settings, r.settings),
    blocks: normalizeBlocks(schema, r.blocks),
    ...(r.disabled === true && !schema.main ? { disabled: true } : {}),
  };
}

/** Normalizes a stored template; required main sections missing from it come from `fallback`. */
function normalizeTemplate(
  raw: unknown,
  fallback: ThemeTemplate,
  placement: Placement,
  schemaFor: (type: string) => SectionSchema | undefined,
): ThemeTemplate {
  const r = asRecord(raw);
  if (!Array.isArray(r.sections)) return fallback;
  const used = new Set<string>();
  const seenMain = new Set<string>();
  const sections: ThemeSection[] = [];
  for (const [i, item] of r.sections.entries()) {
    if (sections.length >= MAX_SECTIONS) break;
    const s = asRecord(item);
    const schema = typeof s.type === "string" ? schemaFor(s.type) : undefined;
    if (!schema || !allowedIn(schema, placement)) continue;
    if (schema.main) {
      if (seenMain.has(schema.type)) continue;
      seenMain.add(schema.type);
    }
    sections.push(normalizeSection(schema, s, uniqueId(s.id, `${schema.type}-${i + 1}`, used)));
  }
  for (const [index, section] of fallback.sections.entries()) {
    if (schemaFor(section.type)?.main && !seenMain.has(section.type)) {
      sections.splice(Math.min(index, sections.length), 0, { ...section, id: uniqueId(section.id, section.type, used) });
    }
  }

  const ids = sections.map((s) => s.id);
  const order = [
    ...new Set(asArray(r.order).filter((id): id is string => typeof id === "string" && ids.includes(id))),
  ];
  for (const id of ids) if (!order.includes(id)) order.push(id);
  return { sections: order.map((id) => sections.find((s) => s.id === id)!), order };
}

export function normalizeTheme(
  raw: unknown,
  defaults: Theme,
  schemaFor: (type: string) => SectionSchema | undefined,
): Theme {
  const r = asRecord(raw);
  const templates = asRecord(r.templates);
  const groups = asRecord(r.groups);
  return {
    id: defaults.id,
    name: defaults.name,
    role: "main",
    settings: resolveSettings(THEME_SETTING_DEFS, { ...defaults.settings, ...asRecord(r.settings) }),
    templates: Object.fromEntries(
      TEMPLATE_NAMES.map((name) => [
        name,
        normalizeTemplate(templates[name], defaults.templates[name], { kind: "template", name }, schemaFor),
      ]),
    ) as Theme["templates"],
    groups: Object.fromEntries(
      SECTION_GROUPS.map((name) => [
        name,
        normalizeTemplate(groups[name], defaults.groups[name], { kind: "group", name }, schemaFor),
      ]),
    ) as Theme["groups"],
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : null,
  };
}

/** A new section from one of its schema presets. */
export function sectionFromPreset(schema: SectionSchema, preset: SectionPreset | undefined, id: string): ThemeSection {
  return normalizeSection(
    schema,
    {
      settings: preset?.settings ?? {},
      blocks: (preset?.blocks ?? []).map((b, i) => ({ id: `${b.type}-${i + 1}`, type: b.type, settings: b.settings ?? {} })),
    },
    id,
  );
}
