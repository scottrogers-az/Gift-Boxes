import "server-only";

import { randomUUID } from "node:crypto";
import { getApps } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { storageBucketName } from "./config";

const PROBE_TTL_MS = 10 * 60 * 1000;
let probe: { at: number; ok: boolean } | null = null;

/** Best effort: deletes every object under `prefix` (e.g. `products/{id}/`); never throws. */
export async function deleteStorageFolder(prefix: string): Promise<void> {
  const bucket = storageBucketName();
  if (!bucket || !isAdminConfigured() || !prefix.endsWith("/")) return;
  try {
    getAdminDb();
    await getStorage(getApps()[0]).bucket(bucket).deleteFiles({ prefix });
  } catch (err) {
    console.warn(`Couldn't delete Storage files under ${prefix}`, err);
  }
}

/**
 * Saves a file from the server and returns a Firebase download URL (the same kind of URL a browser
 * upload produces, so it renders through the optimized Storage image path).
 */
export async function uploadFromServer(path: string, data: Buffer, contentType: string, token: string = randomUUID()): Promise<string> {
  const bucketName = storageBucketName();
  if (!bucketName || !isAdminConfigured()) throw new Error("Storage isn't configured.");
  getAdminDb();
  const file = getStorage(getApps()[0]).bucket(bucketName).file(path);
  await file.save(data, { contentType, metadata: { metadata: { firebaseStorageDownloadTokens: token } } });
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

/** Bucket env set and the bucket exists (it doesn't until the project is on Blaze). */
export async function isStorageConfigured(): Promise<boolean> {
  const bucket = storageBucketName();
  if (!bucket || !isAdminConfigured()) return false;
  if (probe && Date.now() - probe.at < PROBE_TTL_MS) return probe.ok;
  let ok = false;
  try {
    getAdminDb();
    const [exists] = await getStorage(getApps()[0]).bucket(bucket).exists();
    ok = exists;
  } catch (err) {
    console.warn("Storage bucket probe failed", err);
  }
  probe = { at: Date.now(), ok };
  return ok;
}
