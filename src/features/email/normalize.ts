import { resolveSettings } from "@/features/themes/settings";
import { DESIGN_SETTINGS, EMAIL_BLOCKS, newBlock } from "@/features/email/blocks";
import { EMAIL_BLOCK_TYPES, type CampaignUtm, type EmailBlock, type EmailBlockType, type EmailDesign } from "@/features/email/types";

export const MAX_BLOCKS = 60;

function isBlockType(value: unknown): value is EmailBlockType {
  return EMAIL_BLOCK_TYPES.includes(value as EmailBlockType);
}

/**
 * Every stored or submitted design goes through here: unknown blocks are dropped, settings are
 * coerced to their schema (unsafe links and image sources are cleared), unique blocks appear
 * once, and exactly one footer sits at the end, because it carries the unsubscribe link.
 */
export function normalizeEmailDesign(raw: unknown): EmailDesign {
  const r = (raw && typeof raw === "object" ? raw : {}) as { settings?: unknown; blocks?: unknown };
  const seen = new Set<string>();
  const ids = new Set<string>();
  const blocks: EmailBlock[] = [];
  let footer: EmailBlock | null = null;

  for (const item of Array.isArray(r.blocks) ? r.blocks.slice(0, 200) : []) {
    const b = (item ?? {}) as Partial<EmailBlock>;
    if (!isBlockType(b.type)) continue;
    if (b.type !== "footer" && blocks.length >= MAX_BLOCKS - 1) continue;
    const schema = EMAIL_BLOCKS[b.type];
    if (schema.unique && seen.has(b.type)) continue;
    seen.add(b.type);
    let id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) ? b.id : newBlock(b.type).id;
    if (ids.has(id)) id = newBlock(b.type).id;
    ids.add(id);
    const settingIds = new Set(schema.settings.map((s) => s.id));
    const placeholders = Array.isArray(b.placeholders)
      ? b.placeholders.filter((p): p is string => typeof p === "string" && settingIds.has(p))
      : [];
    const block: EmailBlock = {
      id,
      type: b.type,
      settings: resolveSettings(schema.settings, b.settings),
      ...(placeholders.length ? { placeholders } : {}),
    };
    if (b.type === "footer") footer = block;
    else blocks.push(block);
  }
  blocks.push(footer ?? newBlock("footer"));
  return { settings: resolveSettings(DESIGN_SETTINGS, r.settings), blocks };
}

export function normalizeUtm(raw: unknown, fallbackCampaign: string): CampaignUtm {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const clean = (v: unknown, fallback: string) =>
    typeof v === "string" && /^[\w.-]{1,80}$/.test(v.trim()) ? v.trim() : fallback;
  return {
    source: clean(r.source, "email"),
    medium: clean(r.medium, "email"),
    campaign: clean(r.campaign, fallbackCampaign),
  };
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "campaign"
  );
}
