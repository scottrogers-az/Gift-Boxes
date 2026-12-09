"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import type { ActionResult } from "@/features/settings/action-result";
import { SupplierApiError } from "@/features/fulfillment/providers/types";
import {
  SupplierOrderError,
  cancelSupplierOrder,
  submitSupplierOrder,
} from "@/features/fulfillment/server/orders";
import type { SupplierOrder } from "@/features/fulfillment/types";

function validId(id: unknown): id is string {
  return typeof id === "string" && /^[\w-]{1,128}$/.test(id);
}

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof SupplierOrderError || err instanceof SupplierApiError) return { ok: false, error: err.message };
  console.error(err);
  return { ok: false, error: fallback };
}

export async function sendSupplierOrderAction(orderId: unknown): Promise<ActionResult<{ supplierOrder: SupplierOrder }>> {
  await requirePermission("orders");
  if (!validId(orderId)) return { ok: false, error: "Order not found." };
  try {
    const supplierOrder = await submitSupplierOrder(orderId, "staff");
    revalidatePath(`/admin/orders/${orderId}`);
    if (supplierOrder.status === "failed") return { ok: false, error: supplierOrder.error ?? "The supplier didn't accept the order." };
    return { ok: true, supplierOrder };
  } catch (err) {
    return failure(err, "Couldn't send the order. Try again.");
  }
}

export async function cancelSupplierOrderAction(orderId: unknown): Promise<ActionResult<{ supplierOrder: SupplierOrder }>> {
  await requirePermission("orders");
  if (!validId(orderId)) return { ok: false, error: "Order not found." };
  try {
    const supplierOrder = await cancelSupplierOrder(orderId, "staff");
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, supplierOrder };
  } catch (err) {
    return failure(err, "Couldn't cancel the supplier order. Try again.");
  }
}
