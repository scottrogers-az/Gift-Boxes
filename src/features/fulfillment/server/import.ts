import "server-only";

import { newId } from "@/features/products/handle";
import { normalizeProductInput } from "@/features/products/normalize";
import { MAX_PRODUCT_OPTIONS, type ProductInput, type ProductMedia, type ProductVariant } from "@/features/products/types";
import { listAllProducts } from "@/features/products/server/repo";
import { readConnectionFor } from "@/features/fulfillment/server/settings";
import { getCjProduct, searchCjProducts } from "@/features/fulfillment/providers/cj";
import { getPrintfulProduct, listPrintfulProducts } from "@/features/fulfillment/providers/printful";
import {
  SupplierApiError,
  type SupplierProductDetail,
  type SupplierProductSummary,
  type SupplierVariantDetail,
} from "@/features/fulfillment/providers/types";
import { FULFILLMENT_MODEL_INFO, type SupplierProvider } from "@/features/fulfillment/types";
import { markedUpPrice } from "@/features/fulfillment/pricing";

async function connection<P extends SupplierProvider>(provider: P) {
  const found = await readConnectionFor(provider);
  if (!found) throw new SupplierApiError(`Connect ${FULFILLMENT_MODEL_INFO[provider].supplier} in Settings → Fulfilment first.`);
  return found;
}

export async function browseSupplierProducts(
  provider: SupplierProvider,
  query: string,
  page: number,
): Promise<{ products: SupplierProductSummary[]; totalPages: number }> {
  if (provider === "cj") {
    const { credentials } = await connection("cj");
    return searchCjProducts(credentials, query, page);
  }
  const { credentials } = await connection("printful");
  return listPrintfulProducts(credentials, page);
}

export async function fetchSupplierProduct(provider: SupplierProvider, id: string): Promise<SupplierProductDetail> {
  if (provider === "cj") return getCjProduct((await connection("cj")).credentials, id);
  return getPrintfulProduct((await connection("printful")).credentials, id);
}

/** Ids of supplier products already imported, so the dialog can mark them and imports don't duplicate. */
export async function importedSupplierProductIds(provider: SupplierProvider): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const product of await listAllProducts()) {
    for (const v of product.variants) if (v.supplier?.provider === provider) ids.add(v.supplier.productId);
  }
  return ids;
}

/** Builds a draft product from a supplier product; combinations the supplier lacks become unsellable placeholders. */
export function productFromSupplier(
  provider: SupplierProvider,
  detail: SupplierProductDetail,
  markup: number,
): { ok: true; value: ProductInput } | { ok: false; error: string } {
  if (detail.options.length > MAX_PRODUCT_OPTIONS) {
    return { ok: false, error: `This product has ${detail.options.length} options; the store supports ${MAX_PRODUCT_OPTIONS}.` };
  }
  const priceOf = (v: SupplierVariantDetail): number | null =>
    provider === "printful" && v.retailPrice ? v.retailPrice : v.cost !== null ? markedUpPrice(v.cost, markup) : null;
  // Every priced supplier variant is linked, even if unavailable now, so the sync can bring it back.
  const priced = detail.variants.filter((v) => priceOf(v) !== null);
  if (!priced.some((v) => v.available)) {
    return { ok: false, error: "None of this product's variants are available right now." };
  }

  const images = Array.from(new Set([...detail.images, ...priced.map((v) => v.image).filter((s): s is string => !!s)]));
  const media: ProductMedia[] = images.slice(0, 50).map((src) => ({ id: newId(), src, alt: detail.title }));
  const mediaBySrc = new Map(media.map((m) => [m.src, m.id]));
  const syncedAt = new Date().toISOString();
  const seen = new Set<string>();

  const variants: ProductVariant[] = [];
  for (const v of priced) {
    const key = v.optionValues.join("\u0000");
    if (seen.has(key)) continue;
    seen.add(key);
    // Printful makes to order (untracked); an unavailable one is held at zero stock until the sync re-enables it.
    const tracked = provider === "cj" || !v.available;
    variants.push({
      id: newId(),
      title: "",
      optionValues: v.optionValues,
      price: priceOf(v)!,
      compareAtPrice: null,
      sku: v.sku,
      barcode: null,
      inventoryQuantity: provider === "cj" && v.available ? Math.max(0, v.stock ?? 0) : 0,
      inventoryPolicy: "deny",
      tracked,
      weight: v.weightGrams,
      weightUnit: "g",
      requiresShipping: true,
      imageId: v.image ? (mediaBySrc.get(v.image) ?? null) : null,
      supplier: {
        provider,
        productId: detail.id,
        variantId: v.id,
        cost: v.cost,
        costCurrency: detail.currency,
        syncedAt,
      },
    });
  }

  if (variants.length !== priced.length) {
    return { ok: false, error: "Some of this product's variants share the same options, so it can't be imported." };
  }

  const normalized = normalizeProductInput({
    title: detail.title,
    descriptionHtml: detail.descriptionHtml,
    status: "draft",
    vendor: FULFILLMENT_MODEL_INFO[provider].supplier,
    productType: null,
    tags: [],
    options: detail.options.filter((o) => o.values.length > 0),
    variants,
    media,
    collectionIds: [],
    seo: { title: null, description: null },
  });
  if (!normalized.ok) return normalized;
  // Options that don't survive normalising (duplicate names, empty values) would leave variants unlinked.
  if (normalized.value.variants.filter((v) => v.supplier).length !== variants.length) {
    return { ok: false, error: "Couldn't match this product's options to its variants, so it can't be imported." };
  }
  // Generated combinations copy the first variant's settings, so pin the unlinked ones as out of stock.
  return {
    ok: true,
    value: {
      ...normalized.value,
      variants: normalized.value.variants.map((v) =>
        v.supplier ? v : { ...v, tracked: true, inventoryPolicy: "deny" as const, inventoryQuantity: 0, sku: null },
      ),
    },
  };
}
