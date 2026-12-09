"use server";

import { getAdminDb } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";

export interface Subscriber {
  id: string;
  email: string;
  source: string;
  createdAt: string | null;
}

const LIMIT = 5000;

function toIso(value: unknown): string | null {
  if (typeof value === "string") return value;
  const date = (value as { toDate?: () => Date } | null)?.toDate?.();
  return date ? date.toISOString() : null;
}

/** Newsletter sign-ups from the storefront, newest first. */
export async function listSubscribersAction(): Promise<ActionResult<{ subscribers: Subscriber[]; truncated: boolean }>> {
  await requirePermission("marketing");
  try {
    const snap = await getAdminDb().collection("subscribers").limit(LIMIT).get();
    const subscribers = snap.docs
      .map((doc) => ({
        id: doc.id,
        email: typeof doc.get("email") === "string" ? (doc.get("email") as string) : "",
        source: typeof doc.get("source") === "string" ? (doc.get("source") as string) : "",
        createdAt: toIso(doc.get("createdAt")),
      }))
      .filter((s) => s.email)
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return { ok: true, subscribers, truncated: snap.size >= LIMIT };
  } catch (err) {
    return actionError(err, "Couldn't load subscribers.");
  }
}
