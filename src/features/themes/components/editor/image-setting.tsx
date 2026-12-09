"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { ImagePlus, Loader2, X } from "lucide-react";
import { uploadImage } from "@/lib/storage/client";
import { ACCEPTED_IMAGE_TYPES, STORAGE_SETUP_HELP, type StorageFolder } from "@/lib/storage/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface UploadTarget {
  folder: StorageFolder;
  ownerId: string;
}

const THEME_UPLOADS: UploadTarget = { folder: "theme", ownerId: "meridian" };

export function ImageSetting({
  id,
  value,
  onChange,
  storageReady,
  uploadTarget = THEME_UPLOADS,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  storageReady: boolean;
  uploadTarget?: UploadTarget;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const uploaded = await uploadImage(uploadTarget.folder, uploadTarget.ownerId, file);
      onChange(uploaded.src);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function applyUrl() {
    const next = url.trim();
    if (!next) return;
    if (!/^https:\/\//i.test(next) && !next.startsWith("/")) {
      setError("Use an https:// image URL or a /sample/… path.");
      return;
    }
    setError("");
    onChange(next);
    setUrl("");
  }

  return (
    <div className="space-y-2">
      {value ? (
        <div className="group relative aspect-[16/10] overflow-hidden rounded-lg border bg-[repeating-conic-gradient(#f3f3f3_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
          <Image {...imageProps(value)} alt="" fill sizes="300px" className="object-contain" />
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-white/90 text-neutral-700 shadow hover:bg-white"
            aria-label="Remove image"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={!storageReady || uploading}
          onClick={() => fileRef.current?.click()}
          className="group flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 bg-white text-xs text-muted-foreground transition-colors hover:border-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:hover:bg-white disabled:hover:text-muted-foreground"
        >
          {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          {storageReady ? (uploading ? "Uploading…" : "Select image") : "No image"}
          {storageReady && !uploading && (
            <span className="text-[11px] text-neutral-400 group-hover:text-neutral-600">Click to upload</span>
          )}
        </button>
      )}
      {storageReady && value && (
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? "Uploading…" : "Change"}
        </Button>
      )}
      <input
        ref={fileRef}
        id={id}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {!storageReady && <p className="text-xs text-muted-foreground">{STORAGE_SETUP_HELP}</p>}
      <div className="flex gap-1.5">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyUrl())}
          placeholder="Image URL"
          aria-label="Image URL"
          className="h-8 text-xs"
        />
        <Button type="button" variant="outline" size="sm" onClick={applyUrl} disabled={!url.trim()}>
          Use
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
