import "server-only";

import { revalidateTag } from "next/cache";
import { getAdminDb } from "@/lib/firebase/admin";
import { productsCol } from "@/features/products/server/repo";
import { PRODUCTS_TAG } from "@/features/products/server/storefront";
import type { Transaction } from "firebase-admin/firestore";
import {
  OPEN_SUPPLIER_ORDER_STATUSES,
  type FulfillmentModel,
  type FulfillmentSettings,
} from "@/features/fulfillment/types";

export const SUPPLIER_ORDERS = "supplierOrders";

export function supplierOrdersCol() {
  return getAdminDb().collection(SUPPLIER_ORDERS);
}

export interface SwitchBlockers {
  /** Active and draft products, which belong to the current model. */
  liveProducts: number;
  /** Supplier orders that haven't shipped or been cancelled. */
  openSupplierOrders: number;
}

export async function getSwitchBlockers(): Promise<SwitchBlockers> {
  const [products, orders] = await Promise.all([
    productsCol().where("status", "in", ["active", "draft"]).count().get(),
    supplierOrdersCol().where("status", "in", [...OPEN_SUPPLIER_ORDER_STATUSES]).count().get(),
  ]);
  return { liveProducts: products.data().count, openSupplierOrders: orders.data().count };
}

export function canSwitch(blockers: SwitchBlockers): boolean {
  return blockers.liveProducts === 0 && blockers.openSupplierOrders === 0;
}

export class SwitchBlockedError extends Error {
  constructor() {
    super("Archive this store's products and finish open supplier orders before switching.");
    this.name = "SwitchBlockedError";
  }
}

/** A `commitFulfillment` guard: changing model needs no live products and no open supplier orders. */
export function switchGuard(next: FulfillmentModel) {
  return async (tx: Transaction, current: FulfillmentSettings): Promise<void> => {
    if (current.model === next) return;
    const [products, orders] = await Promise.all([
      tx.get(productsCol().where("status", "in", ["active", "draft"]).limit(1)),
      tx.get(supplierOrdersCol().where("status", "in", [...OPEN_SUPPLIER_ORDER_STATUSES]).limit(1)),
    ]);
    if (!products.empty || !orders.empty) throw new SwitchBlockedError();
  };
}

/** Archives every active and draft product so the store can change model. Returns their ids. */
export async function archiveLiveProducts(): Promise<string[]> {
  const snap = await productsCol().where("status", "in", ["active", "draft"]).select().get();
  const now = new Date().toISOString();
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = getAdminDb().batch();
    for (const doc of snap.docs.slice(i, i + 400)) batch.update(doc.ref, { status: "archived", updatedAt: now });
    await batch.commit();
  }
  if (snap.size > 0) revalidateTag(PRODUCTS_TAG);
  return snap.docs.map((d) => d.id);
}
