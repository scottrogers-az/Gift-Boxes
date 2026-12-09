import "server-only";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getOrCreateInstanceId, instanceRef } from "@/lib/instance";
import { APP_VERSION } from "@/config/version";
import {
  BOOT_REPORT_MIN_INTERVAL_MS,
  DAILY_REPORT_MIN_INTERVAL_MS,
  HEARTBEAT_PATH,
  HEARTBEAT_TIMEOUT_MS,
  MOTHERSHIP_URL,
  TELEMETRY_ENABLED,
  detectPlatform,
} from "../config";
import type { HeartbeatPayload } from "../types";

export type ReportReason = "boot" | "daily";

const stateRef = instanceRef;

async function getOrCreateState() {
  const { instanceId, created } = await getOrCreateInstanceId();
  if (created) return { instanceId, firstBoot: true, lastReportedAt: 0, lastDailyAt: 0 };
  const snap = await stateRef().get();
  const lastReportedAt = Number(snap.get("lastReportedAt")) || 0;
  return {
    instanceId,
    // The id may have been created by something else first (QStash schedules), so "never reported" is the signal.
    firstBoot: lastReportedAt === 0,
    lastReportedAt,
    lastDailyAt: Number(snap.get("lastDailyAt")) || 0,
  };
}

async function readOwnerEmail(): Promise<string | null> {
  const db = getAdminDb();
  const ownerUid = (await db.collection("appConfig").doc("main").get()).get("ownerUid") as string | undefined;
  if (!ownerUid) return null;
  return ((await db.collection("staff").doc(ownerUid).get()).get("email") as string | undefined) ?? null;
}

async function count(collection: string): Promise<number | undefined> {
  try {
    return (await getAdminDb().collection(collection).count().get()).data().count;
  } catch {
    return undefined;
  }
}

let lastDailyCheck = 0;

/** Never throws: telemetry must not be able to break a deployment. */
export async function reportHeartbeat(reason: ReportReason): Promise<boolean> {
  if (!TELEMETRY_ENABLED || !MOTHERSHIP_URL || !isAdminConfigured()) return false;
  if (process.env.NODE_ENV !== "production") return false;
  const now = Date.now();
  // The daily trigger runs on admin page loads; skip the Firestore read most of the time.
  if (reason === "daily") {
    if (now - lastDailyCheck < 60 * 60 * 1000) return false;
    lastDailyCheck = now;
  }

  try {
    const state = await getOrCreateState();
    const minGap = reason === "daily" ? DAILY_REPORT_MIN_INTERVAL_MS : BOOT_REPORT_MIN_INTERVAL_MS;
    const last = reason === "daily" ? state.lastDailyAt : state.lastReportedAt;
    if (!state.firstBoot && last > 0 && now - last < minGap) return false;

    const [ownerEmail, productCount, orderCount] = await Promise.all([
      readOwnerEmail().catch(() => null),
      count("products"),
      count("orders"),
    ]);
    const payload: HeartbeatPayload = {
      instanceId: state.instanceId,
      ownerEmail,
      version: APP_VERSION,
      platform: detectPlatform(),
      productCount,
      orderCount,
      firstBoot: state.firstBoot,
    };

    const url = `${MOTHERSHIP_URL}${HEARTBEAT_PATH}`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(HEARTBEAT_TIMEOUT_MS),
      });
      if (!res.ok) console.warn(`[telemetry] heartbeat rejected: ${res.status} (${url})`);
    } finally {
      // Stamp even on failure so an unreachable host isn't retried in a loop.
      await stateRef().set(
        reason === "daily" ? { lastReportedAt: now, lastDailyAt: now } : { lastReportedAt: now },
        { merge: true },
      );
    }
    return true;
  } catch (err) {
    console.warn("[telemetry] report failed", err);
    return false;
  }
}
