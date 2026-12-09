import "server-only";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { asRecord, iso, nonNegativeInt, nullableStr, str } from "@/features/settings/normalize";
import type { FileAsset } from "@/features/content/types";

export function filesCol() {
  return getAdminDb().collection("files");
}

export function normalizeFile(id: string, value: unknown): FileAsset {
  const raw = asRecord(value);
  return {
    id,
    src: str(raw.src, "", 2000),
    alt: str(raw.alt, "", 300),
    filename: str(raw.filename, "file", 300) || "file",
    mimeType: str(raw.mimeType, "", 100),
    size: nonNegativeInt(raw.size, 0),
    storagePath: nullableStr(raw.storagePath, 500),
    createdAt: iso(raw.createdAt),
  };
}

export async function listFiles(): Promise<FileAsset[]> {
  if (!isAdminConfigured()) return [];
  try {
    const snap = await filesCol().orderBy("createdAt", "desc").limit(500).get();
    return snap.docs.map((d) => normalizeFile(d.id, d.data()));
  } catch (err) {
    console.warn("Failed to list files", err);
    return [];
  }
}

/** Object path inside the bucket from a Firebase Storage download URL, if it is one. */
export function storagePathFromUrl(src: string): string | null {
  const match = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?]+)/.exec(src);
  return match ? decodeURIComponent(match[1]) : null;
}
