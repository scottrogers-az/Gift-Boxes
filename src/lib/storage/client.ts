"use client";

import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { getFirebaseAuth } from "@/lib/firebase/client";
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  type StorageFolder,
} from "./config";

export interface UploadedImage {
  src: string;
  width?: number;
  height?: number;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return `${file.name}: use a JPG, PNG, WebP, GIF or AVIF image.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: images must be 10 MB or smaller.`;
  return null;
}

async function imageSize(file: File): Promise<{ width?: number; height?: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return {};
  }
}

/**
 * Uploads to `{folder}/{ownerId}/{random}.{ext}` with the signed-in staff member's
 * Firebase session; storage.rules decide whether the write is allowed.
 */
export async function uploadImage(
  folder: StorageFolder,
  ownerId: string,
  file: File,
): Promise<UploadedImage> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);
  const auth = getFirebaseAuth();
  if (!auth.currentUser) throw new Error("Sign in again to upload images.");

  const name = `${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? "img"}`;
  const objectRef = ref(getStorage(auth.app), `${folder}/${ownerId}/${name}`);
  const [size] = await Promise.all([
    imageSize(file),
    uploadBytes(objectRef, file, { contentType: file.type, cacheControl: "public, max-age=31536000" }),
  ]);
  return { src: await getDownloadURL(objectRef), ...size };
}
