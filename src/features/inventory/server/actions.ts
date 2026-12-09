"use server";

import { revalidateTag } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import type { ActionResult } from "@/features/products/action-result";
import { PRODUCTS_TAG } from "@/features/products/server/storefront";
import { adjustInventory, type InventoryChange } from "./adjust";
import { requireOwnInventory } from "@/features/fulfillment/server/gates";

const MAX_QUANTITY = 1_000_000_000;

export async function adjustInventoryAction(
  productId: unknown,
  variantId: unknown,
  change: unknown,
): Promise<ActionResult<{ available: number }>> {
  const access = await requirePermission("inventory");
  const gate = await requireOwnInventory();
  if (!gate.ok) return gate;
  const validId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,128}$/.test(v);
  if (!validId(productId) || !validId(variantId)) {
    return { ok: false, error: "Unknown variant." };
  }
  const raw = (change ?? {}) as Record<string, unknown>;
  let parsed: InventoryChange;
  if (typeof raw.set === "number" && Number.isFinite(raw.set)) {
    parsed = { set: Math.max(-MAX_QUANTITY, Math.min(MAX_QUANTITY, Math.round(raw.set))) };
  } else if (typeof raw.delta === "number" && Number.isFinite(raw.delta) && raw.delta !== 0) {
    parsed = { delta: Math.max(-MAX_QUANTITY, Math.min(MAX_QUANTITY, Math.round(raw.delta))) };
  } else {
    return { ok: false, error: "Enter a quantity." };
  }

  const result = await adjustInventory(productId, variantId, parsed, "correction", access.uid);
  if (result.ok) revalidateTag(PRODUCTS_TAG);
  return result;
}
