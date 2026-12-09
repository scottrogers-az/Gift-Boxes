import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { getAdminDb } from "@/lib/firebase/admin";

/**
 * Fixed-window limiter shared across serverless instances (Firestore `rateLimits`, Admin SDK
 * only). Returns false once `key` has been used `limit` times in the current window. Fails open
 * on a Firestore error so a hiccup never blocks shoppers.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const ref = getAdminDb().collection("rateLimits").doc(createHash("sha256").update(key).digest("hex").slice(0, 40));
  try {
    return await getAdminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      const start = Number(snap.get("windowStart")) || 0;
      const count = now - start < windowMs ? Number(snap.get("count")) || 0 : 0;
      if (count >= limit) return false;
      tx.set(ref, {
        windowStart: count === 0 ? now : start,
        count: count + 1,
        expireAt: new Date(now + windowMs),
      });
      return true;
    });
  } catch (err) {
    console.warn("[rate-limit] check failed", err);
    return true;
  }
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
