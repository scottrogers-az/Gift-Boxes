import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import { customerIdForEmail, normalizeEmail } from "@/features/customers/server/repo";

export type SuppressionReason = "unsubscribed" | "bounced" | "complained" | "manual";

/**
 * Keyed like customers (email hash), Admin SDK only. Bounced, complained and manual entries are
 * hard blocks for marketing email. Unsubscribes are recorded here for the audit trail, but
 * customer consent is the source of truth for them (a later checkout opt-in resubscribes).
 */
export function suppressionsCol() {
  return getAdminDb().collection("emailSuppressions");
}

const HARD_REASONS: SuppressionReason[] = ["bounced", "complained", "manual"];

/** Bounced, complained or manually blocked: never email this address. */
export async function isHardSuppressed(email: string): Promise<boolean> {
  const reason = (await suppressionsCol().doc(customerIdForEmail(email)).get()).get("reason");
  return HARD_REASONS.includes(reason as SuppressionReason);
}

/** Records a suppression. An unsubscribe never replaces a hard block (bounce, complaint, manual). */
export async function suppressEmail(email: string, reason: SuppressionReason, campaignId?: string | null): Promise<void> {
  const ref = suppressionsCol().doc(customerIdForEmail(email));
  await getAdminDb().runTransaction(async (tx) => {
    const existing = (await tx.get(ref)).get("reason") as SuppressionReason | undefined;
    if (reason === "unsubscribed" && existing && HARD_REASONS.includes(existing)) return;
    tx.set(ref, { email: normalizeEmail(email), reason, campaignId: campaignId ?? null, at: new Date().toISOString() });
  });
}