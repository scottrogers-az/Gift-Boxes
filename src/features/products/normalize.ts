import { slugify, newId } from "./handle";
import { sanitizeHtml } from "./sanitize-html";
import { DEFAULT_VARIANT_TITLE, generateVariants, variantTitle } from "./variants";
import { normalizeSupplierLink } from "@/features/fulfillment/normalize";
import {
  MAX_PRODUCT_OPTIONS,
  PRODUCT_STATUSES,
  WEIGHT_UNITS,
  type ProductInput,
  type ProductMedia,
  type ProductOption,
  type ProductStatus,
  type ProductVariant,
  type WeightUnit,
} from "./types";

const MAX_VARIANTS = 100;
const MAX_MEDIA = 50;

type Raw = Record<string, unknown>;

const asRecord = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

export function cleanString(v: unknown, max = 255): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function nullableString(v: unknown, max = 255): string | null {
  return cleanString(v, max) || null;
}

function intOr(v: unknown, fallback: number, min = Number.MIN_SAFE_INTEGER): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.round(n)) : fallback;
}

function nullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function isSafeMediaSrc(src: string): boolean {
  return /^https:\/\//i.test(src) || (src.startsWith("/") && !/^\/[/\\]/.test(src));
}

export function normalizeTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of list) {
    const tag = cleanString(item, 255);
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      tags.push(tag);
    }
  }
  return tags.slice(0, 250);
}

function normalizeOptions(v: unknown): ProductOption[] {
  const list = Array.isArray(v) ? v : [];
  const options: ProductOption[] = [];
  for (const item of list.slice(0, MAX_PRODUCT_OPTIONS)) {
    const raw = asRecord(item);
    const name = cleanString(raw.name, 255);
    const values = Array.from(
      new Set((Array.isArray(raw.values) ? raw.values : []).map((x) => cleanString(x)).filter(Boolean)),
    );
    if (name && values.length && !options.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      options.push({ name, values });
    }
  }
  if (options.length === 1 && options[0].name === "Title" && options[0].values.join() === DEFAULT_VARIANT_TITLE) {
    return [];
  }
  return options;
}

export function normalizeMedia(v: unknown): ProductMedia[] {
  const list = Array.isArray(v) ? v : [];
  const media: ProductMedia[] = [];
  for (const item of list.slice(0, MAX_MEDIA)) {
    const raw = asRecord(item);
    const src = cleanString(raw.src, 2048);
    if (!src || !isSafeMediaSrc(src)) continue;
    const entry: ProductMedia = {
      id: cleanString(raw.id, 64) || newId(),
      src,
      alt: cleanString(raw.alt, 512),
    };
    const width = nullableNumber(raw.width);
    const height = nullableNumber(raw.height);
    if (width && height) {
      entry.width = Math.round(width);
      entry.height = Math.round(height);
    }
    media.push(entry);
  }
  return media;
}

function normalizeVariant(v: unknown, mediaIds: Set<string>): ProductVariant {
  const raw = asRecord(v);
  const optionValues = (Array.isArray(raw.optionValues) ? raw.optionValues : []).map((x) => cleanString(x));
  const weightUnit = WEIGHT_UNITS.includes(raw.weightUnit as WeightUnit)
    ? (raw.weightUnit as WeightUnit)
    : "kg";
  const imageId = cleanString(raw.imageId, 64);
  const compareAt = raw.compareAtPrice === null || raw.compareAtPrice === undefined || raw.compareAtPrice === ""
    ? null
    : intOr(raw.compareAtPrice, 0, 0);
  return {
    id: cleanString(raw.id, 64) || newId(),
    title: variantTitle(optionValues),
    optionValues,
    price: intOr(raw.price, 0, 0),
    compareAtPrice: compareAt || null,
    sku: nullableString(raw.sku),
    barcode: nullableString(raw.barcode),
    inventoryQuantity: intOr(raw.inventoryQuantity, 0),
    inventoryPolicy: raw.inventoryPolicy === "continue" ? "continue" : "deny",
    tracked: raw.tracked !== false,
    weight: nullableNumber(raw.weight),
    weightUnit,
    requiresShipping: raw.requiresShipping !== false,
    imageId: imageId && mediaIds.has(imageId) ? imageId : null,
    ...(raw.supplier ? { supplier: normalizeSupplierLink(raw.supplier) } : {}),
  };
}

export type NormalizeResult =
  | { ok: true; value: ProductInput }
  | { ok: false; error: string };

/** Validates and cleans product data from the admin form or a CSV import. */
export function normalizeProductInput(input: unknown): NormalizeResult {
  const raw = asRecord(input);
  const title = cleanString(raw.title);
  if (!title) return { ok: false, error: "Title can't be blank." };

  const status: ProductStatus = PRODUCT_STATUSES.includes(raw.status as ProductStatus)
    ? (raw.status as ProductStatus)
    : "draft";
  const media = normalizeMedia(raw.media);
  const mediaIds = new Set(media.map((m) => m.id));
  const options = normalizeOptions(raw.options);

  const rawVariants = (Array.isArray(raw.variants) ? raw.variants : [])
    .slice(0, MAX_VARIANTS)
    .map((v) => normalizeVariant(v, mediaIds));
  // Regenerating guarantees exactly one variant per option combination.
  const variants = generateVariants(options, rawVariants);
  if (variants.length > MAX_VARIANTS) {
    return { ok: false, error: `Products can have at most ${MAX_VARIANTS} variants.` };
  }

  const seo = asRecord(raw.seo);
  const collectionIds = Array.from(
    new Set((Array.isArray(raw.collectionIds) ? raw.collectionIds : []).map((x) => cleanString(x, 128)).filter(Boolean)),
  );

  return {
    ok: true,
    value: {
      handle: slugify(cleanString(raw.handle) || title),
      title,
      descriptionHtml: sanitizeHtml(cleanString(raw.descriptionHtml, 100_000)),
      status,
      vendor: nullableString(raw.vendor),
      productType: nullableString(raw.productType),
      tags: normalizeTags(raw.tags),
      options,
      variants,
      media,
      collectionIds,
      seo: {
        title: nullableString(seo.title, 70),
        description: nullableString(seo.description, 320),
      },
    },
  };
}
