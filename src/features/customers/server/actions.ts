"use server";

import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import type { Customer, MarketingConsentState } from "@/features/customers/types";
import { updateCustomer } from "@/features/customers/server/repo";

export interface UpdateCustomerInput {
  note?: string | null;
  tags?: string[];
  emailMarketingConsent?: MarketingConsentState;
}

const CONSENT: MarketingConsentState[] = ["subscribed", "not_subscribed", "unsubscribed", "pending"];

export async function updateCustomerAction(id: unknown, input: UpdateCustomerInput): Promise<ActionResult> {
  await requirePermission("customers");
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return { ok: false, error: "Customer not found." };
  const patch: Partial<Pick<Customer, "note" | "tags" | "emailMarketingConsent">> = {};
  if (input.note !== undefined) {
    patch.note = typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 5000) : null;
  }
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags)) return { ok: false, error: "Tags must be a list." };
    patch.tags = Array.from(
      new Set(input.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().slice(0, 255)).filter(Boolean)),
    ).slice(0, 250);
  }
  if (input.emailMarketingConsent !== undefined) {
    if (!CONSENT.includes(input.emailMarketingConsent)) return { ok: false, error: "Unknown consent state." };
    patch.emailMarketingConsent = { state: input.emailMarketingConsent, updatedAt: new Date().toISOString(), source: "staff" };
  }
  try {
    if (!(await updateCustomer(id, patch))) return { ok: false, error: "Customer not found." };
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}
