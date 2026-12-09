import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import type { EventPayload, EventType } from "./types";

// Logging an event must never break the action that triggered it.
export async function emitEvent(
  type: EventType,
  payload: EventPayload = {},
): Promise<string | null> {
  if (!isAdminConfigured()) return null;
  try {
    const ref = await getAdminDb().collection("events").add({
      type,
      payload,
      createdAt: FieldValue.serverTimestamp(),
    });
    await import("@/features/integrations/server/deliver")
      .then((m) => m.dispatchIntegrations(ref.id, type, payload))
      .catch((err) => console.error(`Failed to dispatch ${type} to integrations`, err));
    return ref.id;
  } catch (err) {
    console.error(`Failed to record ${type} event`, err);
    return null;
  }
}
