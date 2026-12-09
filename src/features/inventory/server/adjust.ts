import "server-only";

import type { Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { emitEvent } from "@/lib/events/emit";
import { queueBackInStockAlerts } from "@/features/not-plugins/server/back-in-stock";
import { productFromDoc, productsCol } from "@/features/products/server/repo";
import type { Product } from "@/features/products/types";
import type {
  InventoryAdjustment,
  InventoryAdjustmentReason,
} from "@/features/inventory/types";

export const INVENTORY_ADJUSTMENTS = "inventoryAdjustments";
// Single-location MVP; multi-location inventory slots in under this id scheme.
export const DEFAULT_LOCATION_ID = "default";

export interface AdjustmentRecord {
  productId: string;
  variantId: string;
  delta: number;
  available: number;
  reason: InventoryAdjustmentReason;
  orderId?: string | null;
  actorUid?: string | null;
}

export async function recordInventoryAdjustments(adjustments: AdjustmentRecord[]): Promise<void> {
  const changed = adjustments.filter((a) => a.delta !== 0);
  if (changed.length === 0) return;
  const db = getAdminDb();
  const batch = db.batch();
  const createdAt = new Date().toISOString();
  for (const a of changed) {
    const ref = db.collection(INVENTORY_ADJUSTMENTS).doc();
    const doc: Omit<InventoryAdjustment, "id"> & { available: number; actorUid: string | null } = {
      productId: a.productId,
      variantId: a.variantId,
      locationId: DEFAULT_LOCATION_ID,
      delta: a.delta,
      available: a.available,
      reason: a.reason,
      orderId: a.orderId ?? null,
      actorUid: a.actorUid ?? null,
      createdAt,
    };
    batch.set(ref, doc);
  }
  await batch.commit();
  queueBackInStockAlerts(changed.filter((a) => a.delta > 0 && a.available > 0).map((a) => a.productId));
  await Promise.all(
    changed.map((a) =>
      emitEvent("inventory.changed", {
        productId: a.productId,
        variantId: a.variantId,
        locationId: DEFAULT_LOCATION_ID,
        delta: a.delta,
        available: a.available,
        reason: a.reason,
      }),
    ),
  );
}

export type InventoryChange = { delta: number } | { set: number };

export async function adjustInventory(
  productId: string,
  variantId: string,
  change: InventoryChange,
  reason: InventoryAdjustmentReason,
  actorUid: string | null,
): Promise<{ ok: true; available: number } | { ok: false; error: string }> {
  const ref = productsCol().doc(productId);
  const result = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data();
    const variants = Array.isArray(data?.variants) ? [...data.variants] : null;
    const index = variants?.findIndex((v) => v?.id === variantId) ?? -1;
    if (!variants || index === -1) return null;
    const current = Number(variants[index].inventoryQuantity) || 0;
    const next = "set" in change ? Math.round(change.set) : current + Math.round(change.delta);
    variants[index] = { ...variants[index], inventoryQuantity: next };
    tx.update(ref, { variants, updatedAt: new Date().toISOString() });
    return { delta: next - current, available: next };
  });
  if (!result) return { ok: false, error: "Variant not found." };
  await recordInventoryAdjustments([{ productId, variantId, ...result, reason, actorUid }]);
  return { ok: true, available: result.available };
}

export interface InventoryDelta {
  productId: string;
  variantId: string;
  delta: number;
}

export interface AppliedInventoryDelta extends AdjustmentRecord {
  /** Stock went below zero on a variant that doesn't allow overselling. */
  oversold: boolean;
}

/**
 * Applies stock deltas inside the caller's transaction (all reads happen before any write,
 * so the caller may read first and write after). Untracked variants are skipped; stock may
 * go negative, since a paid order can't be refused. Pass the result to
 * `recordInventoryAdjustments` once the transaction commits.
 */
export async function applyInventoryDeltasInTransaction(
  tx: Transaction,
  deltas: InventoryDelta[],
  reason: InventoryAdjustmentReason,
  orderId: string | null,
): Promise<AppliedInventoryDelta[]> {
  const productIds = Array.from(new Set(deltas.map((d) => d.productId)));
  if (productIds.length === 0) return [];
  const refs = productIds.map((id) => productsCol().doc(id));
  const snaps = await tx.getAll(...refs);
  const applied: AppliedInventoryDelta[] = [];
  const now = new Date().toISOString();
  snaps.forEach((snap, i) => {
    const variants = Array.isArray(snap.data()?.variants) ? [...snap.data()!.variants] : null;
    if (!variants) return;
    let changed = false;
    for (const d of deltas.filter((x) => x.productId === snap.id)) {
      const index = variants.findIndex((v) => v?.id === d.variantId);
      if (index === -1 || variants[index].tracked === false) continue;
      const current = Number(variants[index].inventoryQuantity) || 0;
      const next = current + Math.round(d.delta);
      variants[index] = { ...variants[index], inventoryQuantity: next };
      changed = true;
      applied.push({
        productId: d.productId,
        variantId: d.variantId,
        delta: next - current,
        available: next,
        reason,
        orderId,
        oversold: next < 0 && variants[index].inventoryPolicy !== "continue",
      });
    }
    if (changed) tx.update(refs[i], { variants, updatedAt: now });
  });
  return applied;
}

/** Logs quantity edits made from the product form. */
export async function recordProductInventoryEdits(
  previous: Product | null,
  next: Product,
  actorUid: string | null,
): Promise<void> {
  const before = new Map(previous?.variants.map((v) => [v.id, v.inventoryQuantity]) ?? []);
  await recordInventoryAdjustments(
    next.variants.map((v) => ({
      productId: next.id,
      variantId: v.id,
      delta: v.inventoryQuantity - (before.get(v.id) ?? 0),
      available: v.inventoryQuantity,
      reason: previous ? "correction" : "received",
      actorUid,
    })),
  );
}

export async function listInventoryProducts(): Promise<Product[]> {
  const snap = await productsCol().get();
  return snap.docs
    .map(productFromDoc)
    .filter((p): p is Product => p !== null && p.status !== "archived")
    .sort((a, b) => a.title.localeCompare(b.title));
}
