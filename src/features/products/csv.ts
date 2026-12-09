import { fromMinor, toMinor } from "@/lib/money";
import { newId } from "./handle";
import { normalizeTags } from "./normalize";
import { DEFAULT_VARIANT_TITLE } from "./variants";
import type {
  Product,
  ProductMedia,
  ProductStatus,
  ProductVariant,
  WeightUnit,
} from "./types";

/** RFC 4180 parser: quoted fields, escaped quotes, CRLF/LF, optional BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

// Spreadsheet apps run cells starting with these as formulas; plain numbers are left alone.
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

function escapeCell(raw: string): string {
  const value = FORMULA_START.test(raw) && !PLAIN_NUMBER.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map(escapeCell).join(",")).join("\r\n") + "\r\n";
}

export const SHOPIFY_PRODUCT_COLUMNS = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Vendor",
  "Type",
  "Tags",
  "Published",
  "Option1 Name",
  "Option1 Value",
  "Option2 Name",
  "Option2 Value",
  "Option3 Name",
  "Option3 Value",
  "Variant SKU",
  "Variant Grams",
  "Variant Inventory Tracker",
  "Variant Inventory Qty",
  "Variant Inventory Policy",
  "Variant Fulfillment Service",
  "Variant Price",
  "Variant Compare At Price",
  "Variant Requires Shipping",
  "Variant Taxable",
  "Variant Barcode",
  "Image Src",
  "Image Position",
  "Image Alt Text",
  "SEO Title",
  "SEO Description",
  "Variant Image",
  "Variant Weight Unit",
  "Status",
] as const;

const GRAMS_PER_UNIT: Record<WeightUnit, number> = { g: 1, kg: 1000, lb: 453.592, oz: 28.3495 };

/** Raw product data ready for normalizeProductInput on the server. */
export interface ParsedCsvProduct {
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  status: ProductStatus;
  options: { name: string; values: string[] }[];
  variants: Partial<ProductVariant>[];
  media: ProductMedia[];
  seo: { title: string | null; description: string | null };
}

export interface ParsedCsv {
  products: ParsedCsvProduct[];
  errors: string[];
  rowCount: number;
}

const truthy = (v: string) => /^(true|yes|1)$/i.test(v.trim());

function decimalToMinor(value: string, currencyCode: string): number | null {
  const cleaned = value.replace(/[^0-9.\-]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? toMinor(n, currencyCode) : null;
}

export function parseShopifyProductCsv(text: string, currencyCode = "USD"): ParsedCsv {
  const rows = parseCsv(text);
  if (rows.length < 2) {
    return { products: [], errors: ["The file has no product rows."], rowCount: 0 };
  }
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name.toLowerCase());
  if (col("Handle") === -1) {
    return {
      products: [],
      errors: ["Missing the Handle column. Use a CSV exported from Shopify or this store."],
      rowCount: rows.length - 1,
    };
  }
  const get = (row: string[], name: string) => {
    const i = col(name);
    const value = i === -1 ? "" : (row[i] ?? "").trim();
    return /^'[=+\-@]/.test(value) ? value.slice(1) : value;
  };

  const byHandle = new Map<string, ParsedCsvProduct>();
  const errors: string[] = [];

  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    const handle = get(row, "Handle").toLowerCase();
    if (!handle) {
      errors.push(`Row ${line}: missing Handle, skipped.`);
      return;
    }

    let product = byHandle.get(handle);
    if (!product) {
      const title = get(row, "Title");
      if (!title) {
        errors.push(`Row ${line}: "${handle}" has no Title on its first row, skipped.`);
        return;
      }
      const statusCell = get(row, "Status").toLowerCase();
      const status: ProductStatus =
        statusCell === "active" || statusCell === "draft" || statusCell === "archived"
          ? statusCell
          : truthy(get(row, "Published"))
            ? "active"
            : "draft";
      product = {
        handle,
        title,
        descriptionHtml: get(row, "Body (HTML)"),
        vendor: get(row, "Vendor") || null,
        productType: get(row, "Type") || get(row, "Product Category").split(">").pop()?.trim() || null,
        tags: normalizeTags(get(row, "Tags")),
        status,
        options: [1, 2, 3]
          .map((n) => get(row, `Option${n} Name`))
          .filter(Boolean)
          .map((name) => ({ name, values: [] })),
        variants: [],
        media: [],
        seo: {
          title: get(row, "SEO Title") || null,
          description: get(row, "SEO Description") || null,
        },
      };
      byHandle.set(handle, product);
    }

    const addMedia = (src: string, alt: string): string | null => {
      if (!/^https?:\/\//i.test(src) && !src.startsWith("/")) return null;
      const secureSrc = src.replace(/^http:\/\//i, "https://");
      const existing = product!.media.find((m) => m.src === secureSrc);
      if (existing) return existing.id;
      const media = { id: newId(), src: secureSrc, alt: alt || product!.title };
      product!.media.push(media);
      return media.id;
    };

    const imageSrc = get(row, "Image Src");
    if (imageSrc) addMedia(imageSrc, get(row, "Image Alt Text"));

    const optionValues = product.options.map((_, i) => get(row, `Option${i + 1} Value`));
    const isVariantRow =
      optionValues.some(Boolean) || get(row, "Variant Price") !== "" || get(row, "Variant SKU") !== "";
    if (!isVariantRow) return;

    product.options.forEach((option, i) => {
      if (optionValues[i] && !option.values.includes(optionValues[i])) option.values.push(optionValues[i]);
    });

    const unitCell = get(row, "Variant Weight Unit").toLowerCase();
    const weightUnit: WeightUnit = unitCell in GRAMS_PER_UNIT ? (unitCell as WeightUnit) : "kg";
    const grams = Number(get(row, "Variant Grams"));
    const variantImage = get(row, "Variant Image");
    const qty = Number(get(row, "Variant Inventory Qty"));
    const isDefault = product.options.length === 1 && optionValues[0] === DEFAULT_VARIANT_TITLE;

    product.variants.push({
      optionValues: isDefault ? [] : optionValues,
      price: decimalToMinor(get(row, "Variant Price"), currencyCode) ?? 0,
      compareAtPrice: decimalToMinor(get(row, "Variant Compare At Price"), currencyCode),
      sku: get(row, "Variant SKU") || null,
      barcode: get(row, "Variant Barcode").replace(/^'/, "") || null,
      inventoryQuantity: Number.isFinite(qty) ? Math.round(qty) : 0,
      inventoryPolicy: get(row, "Variant Inventory Policy").toLowerCase() === "continue" ? "continue" : "deny",
      tracked: get(row, "Variant Inventory Tracker") !== "",
      weight: Number.isFinite(grams) && grams > 0 ? Number((grams / GRAMS_PER_UNIT[weightUnit]).toFixed(3)) : null,
      weightUnit,
      requiresShipping: get(row, "Variant Requires Shipping") === "" || truthy(get(row, "Variant Requires Shipping")),
      imageId: variantImage ? addMedia(variantImage, "") : null,
    });
  });

  return { products: Array.from(byHandle.values()), errors, rowCount: rows.length - 1 };
}

function formatDecimal(minor: number | null, currencyCode: string): string {
  return minor === null ? "" : String(fromMinor(minor, currencyCode));
}

export function productsToShopifyCsv(products: Product[], currencyCode = "USD"): string {
  const rows: string[][] = [[...SHOPIFY_PRODUCT_COLUMNS]];
  for (const p of products) {
    const mediaById = new Map(p.media.map((m) => [m.id, m]));
    const lineCount = Math.max(p.variants.length, p.media.length, 1);
    for (let i = 0; i < lineCount; i++) {
      const v = p.variants[i];
      const m = p.media[i];
      const first = i === 0;
      const optionNames = p.options.length ? p.options.map((o) => o.name) : ["Title"];
      const values = v ? (v.optionValues.length ? v.optionValues : [DEFAULT_VARIANT_TITLE]) : [];
      const cell: Record<(typeof SHOPIFY_PRODUCT_COLUMNS)[number], string> = {
        Handle: p.handle,
        Title: first ? p.title : "",
        "Body (HTML)": first ? p.descriptionHtml : "",
        Vendor: first ? p.vendor ?? "" : "",
        Type: first ? p.productType ?? "" : "",
        Tags: first ? p.tags.join(", ") : "",
        Published: first ? String(p.status === "active").toUpperCase() : "",
        "Option1 Name": first ? optionNames[0] ?? "" : "",
        "Option1 Value": values[0] ?? "",
        "Option2 Name": first ? optionNames[1] ?? "" : "",
        "Option2 Value": values[1] ?? "",
        "Option3 Name": first ? optionNames[2] ?? "" : "",
        "Option3 Value": values[2] ?? "",
        "Variant SKU": v?.sku ?? "",
        "Variant Grams": v?.weight ? String(Math.round(v.weight * GRAMS_PER_UNIT[v.weightUnit])) : v ? "0" : "",
        "Variant Inventory Tracker": v?.tracked ? "shopify" : "",
        "Variant Inventory Qty": v ? String(v.inventoryQuantity) : "",
        "Variant Inventory Policy": v?.inventoryPolicy ?? "",
        "Variant Fulfillment Service": v ? "manual" : "",
        "Variant Price": v ? formatDecimal(v.price, currencyCode) : "",
        "Variant Compare At Price": v ? formatDecimal(v.compareAtPrice, currencyCode) : "",
        "Variant Requires Shipping": v ? String(v.requiresShipping).toUpperCase() : "",
        "Variant Taxable": v ? "TRUE" : "",
        "Variant Barcode": v?.barcode ?? "",
        "Image Src": m?.src ?? "",
        "Image Position": m ? String(i + 1) : "",
        "Image Alt Text": m?.alt ?? "",
        "SEO Title": first ? p.seo.title ?? "" : "",
        "SEO Description": first ? p.seo.description ?? "" : "",
        "Variant Image": v?.imageId ? mediaById.get(v.imageId)?.src ?? "" : "",
        "Variant Weight Unit": v?.weightUnit ?? "",
        Status: first ? p.status : "",
      };
      rows.push(SHOPIFY_PRODUCT_COLUMNS.map((c) => cell[c]));
    }
  }
  return toCsv(rows);
}
