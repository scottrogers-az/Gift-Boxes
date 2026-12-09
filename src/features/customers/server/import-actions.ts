"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { setEmailConsent } from "@/features/customers/server/repo";
import type { CustomerCsvRow } from "@/features/customers/csv";
import { cleanEmail } from "@/features/marketing/email-address";

const MAX_ROWS = 100;

function cleanRow(raw: unknown): CustomerCsvRow | null {
  const r = (raw ?? {}) as Partial<CustomerCsvRow>;
  const email = cleanEmail(r.email);
  if (!email) return null;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : null);
  return {
    email,
    firstName: text(r.firstName),
    lastName: text(r.lastName),
    acceptsEmailMarketing: r.acceptsEmailMarketing === true,
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 60)).slice(0, 50) : [],
  };
}

/**
 * One chunk of a customer CSV import. Creates missing customers and fills empty names; marks
 * people subscribed only when their row says so and staff confirmed they agreed to marketing.
 * Never unsubscribes anyone.
 */
export async function importCustomersAction(
  rawRows: unknown,
  consentConfirmed: unknown,
): Promise<ActionResult<{ created: number; updated: number; subscribed: number; skipped: number }>> {
  await requirePermission("customers");
  if (!Array.isArray(rawRows) || rawRows.length > MAX_ROWS) return { ok: false, error: "Send at most 100 rows at a time." };
  const counts = { created: 0, updated: 0, subscribed: 0, skipped: 0 };
  try {
    for (const raw of rawRows) {
      const row = cleanRow(raw);
      if (!row) {
        counts.skipped++;
        continue;
      }
      const subscribe = row.acceptsEmailMarketing && consentConfirmed === true;
      const result = await setEmailConsent({
        email: row.email,
        state: subscribe ? "subscribed" : undefined,
        source: "import",
        firstName: row.firstName,
        lastName: row.lastName,
        tags: row.tags,
        keepIfSubscribed: true,
        keepIfUnsubscribed: true,
      });
      if (result.created) counts.created++;
      else counts.updated++;
      if (subscribe && result.changed) counts.subscribed++;
    }
    revalidatePath("/admin/customers");
    return { ok: true, ...counts };
  } catch (err) {
    return actionError(err, "The import stopped part-way. Rows already imported were saved.");
  }
}
