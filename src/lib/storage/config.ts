export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];

/** Top-level folders writable by staff; mirrored in storage.rules. */
export type StorageFolder = "products" | "collections" | "theme" | "files" | "email";

export function storageBucketName(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || null;
}

export const STORAGE_SETUP_HELP =
  "Image uploads use Firebase Storage, which needs the Blaze plan. See SETUP.md (Firebase Storage). You can still add images from a URL.";
