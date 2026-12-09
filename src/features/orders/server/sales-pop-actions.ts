"use server";

import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import type { SalesPopEntry } from "@/features/orders/sales-pop";
import {
  clearSeedSalesPopFeed,
  deleteSalesPopEntry,
  listSalesPopFeed,
  seedSalesPopFeed,
} from "@/lib/firestore/seed-orders";

export async function listSalesPopFeedAction(): Promise<SalesPopEntry[]> {
  await requirePermission("marketing");
  if (!isAdminConfigured()) return [];
  return listSalesPopFeed();
}

export async function seedSalesPopFeedAction(): Promise<ActionResult> {
  await requirePermission("marketing");
  try {
    await seedSalesPopFeed();
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't add demo entries.");
  }
}

export async function clearSeedSalesPopFeedAction(): Promise<ActionResult> {
  await requirePermission("marketing");
  try {
    await clearSeedSalesPopFeed();
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't clear demo entries.");
  }
}

export async function deleteSalesPopEntryAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return { ok: false, error: "Entry not found." };
  try {
    await deleteSalesPopEntry(id);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't remove the entry.");
  }
}
