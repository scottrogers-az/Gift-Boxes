import "server-only";

import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { TELEMETRY_COLLECTION, TELEMETRY_DOC_ID } from "@/features/telemetry/config";

// One id per deployment, in the doc telemetry has always used; also names QStash schedules.
export function instanceRef() {
  return getAdminDb().collection(TELEMETRY_COLLECTION).doc(TELEMETRY_DOC_ID);
}

/** This deployment's stable id. Transactional so concurrent cold starts agree on one. */
export async function getOrCreateInstanceId(): Promise<{ instanceId: string; created: boolean }> {
  return getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(instanceRef());
    const existing = snap.get("instanceId") as string | undefined;
    if (existing) return { instanceId: existing, created: false };
    const instanceId = randomUUID();
    tx.set(instanceRef(), { instanceId, createdAt: FieldValue.serverTimestamp() }, { merge: true });
    return { instanceId, created: true };
  });
}
