"use server";

import { revalidatePath } from "next/cache";
import { getApps } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { isSafeUrl, str } from "@/features/settings/normalize";
import { filesCol, normalizeFile, storagePathFromUrl } from "@/features/content/server/files";
import { storageBucketName } from "@/lib/storage/config";

const FILES_PATH = "/admin/content/files";

export async function recordFile(input: {
  src: string;
  filename: string;
  mimeType: string;
  size: number;
}): Promise<ActionResult<{ id: string }>> {
  await requirePermission("content");
  const src = str(input.src, "", 2000);
  if (!isSafeUrl(src)) {
    return { ok: false, error: "Enter a valid https:// URL." };
  }
  const storagePath = storagePathFromUrl(src);
  if (storagePath && !storagePath.startsWith("files/")) {
    return { ok: false, error: "Uploads must be stored under files/." };
  }
  try {
    const file = normalizeFile("", {
      ...input,
      src,
      filename: input.filename || src.split("/").pop()?.split("?")[0] || "file",
      storagePath,
    });
    const ref = await filesCol().add({
      src: file.src,
      alt: file.alt,
      filename: file.filename,
      mimeType: file.mimeType,
      size: file.size,
      storagePath: file.storagePath,
      createdAt: new Date().toISOString(),
    });
    revalidatePath(FILES_PATH);
    return { ok: true, id: ref.id };
  } catch (err) {
    return actionError(err, "Couldn't save the file.");
  }
}

export async function deleteFile(id: string): Promise<ActionResult> {
  await requirePermission("content");
  try {
    const ref = filesCol().doc(id);
    const snap = await ref.get();
    if (!snap.exists) return { ok: false, error: "File not found." };
    const { storagePath } = normalizeFile(id, snap.data());
    const bucket = storageBucketName();
    if ((storagePath?.startsWith("files/") || storagePath?.startsWith("ai/")) && bucket) {
      await getStorage(getApps()[0])
        .bucket(bucket)
        .file(storagePath)
        .delete({ ignoreNotFound: true })
        .catch((err) => console.warn("Storage delete failed", err));
    }
    await ref.delete();
    revalidatePath(FILES_PATH);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the file.");
  }
}
