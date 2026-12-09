"use server";

import { revalidateTag } from "next/cache";
import { emitEvent } from "@/lib/events/emit";
import { requirePermission } from "@/features/staff/server/access";
import type { ActionResult } from "@/features/settings/action-result";
import { newProductId, saveProduct } from "@/features/products/server/repo";
import { PRODUCTS_TAG } from "@/features/products/server/storefront";
import { recordProductInventoryEdits } from "@/features/inventory/server/adjust";
import { ModelChangedError, getFulfillmentModel } from "@/features/fulfillment/server/settings";
import {
  browseSupplierProducts,
  fetchSupplierProduct,
  importedSupplierProductIds,
  productFromSupplier,
} from "@/features/fulfillment/server/import";
import { SupplierApiError, type SupplierProductSummary } from "@/features/fulfillment/providers/types";
import { isSupplierProvider, type SupplierProvider } from "@/features/fulfillment/types";
import { clampMarkup } from "@/features/fulfillment/pricing";

export interface BrowseResult {
  products: (SupplierProductSummary & { imported: boolean })[];
  totalPages: number;
}

async function activeSupplier(): Promise<SupplierProvider | null> {
  const model = await getFulfillmentModel();
  return isSupplierProvider(model) ? model : null;
}

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof SupplierApiError || err instanceof ModelChangedError) return { ok: false, error: err.message };
  console.error(err);
  return { ok: false, error: fallback };
}

export async function browseSupplierProductsAction(query: unknown, page: unknown): Promise<ActionResult<BrowseResult>> {
  await requirePermission("products");
  const provider = await activeSupplier();
  if (!provider) return { ok: false, error: "Connect a supplier in Settings → Fulfilment first." };
  const q = typeof query === "string" ? query.trim().slice(0, 100) : "";
  const p = typeof page === "number" && Number.isInteger(page) ? Math.min(Math.max(page, 1), 200) : 1;
  try {
    const [result, imported] = await Promise.all([browseSupplierProducts(provider, q, p), importedSupplierProductIds(provider)]);
    return {
      ok: true,
      totalPages: result.totalPages,
      products: result.products.map((product) => ({ ...product, imported: imported.has(product.id) })),
    };
  } catch (err) {
    return failure(err, "Couldn't load the supplier's products. Try again.");
  }
}

export async function importSupplierProductAction(
  supplierProductId: unknown,
  markupInput: unknown,
): Promise<ActionResult<{ productId: string }>> {
  const access = await requirePermission("products");
  const provider = await activeSupplier();
  if (!provider) return { ok: false, error: "Connect a supplier in Settings → Fulfilment first." };
  if (typeof supplierProductId !== "string" || !/^[\w-]{1,128}$/.test(supplierProductId)) {
    return { ok: false, error: "Unknown product." };
  }
  const markup = clampMarkup(markupInput);
  try {
    if ((await importedSupplierProductIds(provider)).has(supplierProductId)) {
      return { ok: false, error: "That product is already in your store." };
    }
    const built = productFromSupplier(provider, await fetchSupplierProduct(provider, supplierProductId), markup);
    if (!built.ok) return built;
    const { product, previous } = await saveProduct(newProductId(), built.value, undefined, undefined, provider);
    await recordProductInventoryEdits(previous, product, access.uid);
    await emitEvent("product.updated", { productId: product.id, action: "created", source: provider });
    revalidateTag(PRODUCTS_TAG);
    return { ok: true, productId: product.id };
  } catch (err) {
    return failure(err, "Couldn't import the product. Try again.");
  }
}
