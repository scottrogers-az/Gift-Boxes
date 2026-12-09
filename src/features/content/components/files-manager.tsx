"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Trash2, Upload } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { EmptyState } from "@/components/admin/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormMessage } from "@/features/settings/components/form-kit";
import { deleteFile, recordFile } from "@/features/content/server/file-actions";
import { uploadImage } from "@/lib/storage/client";
import { ACCEPTED_IMAGE_TYPES, STORAGE_SETUP_HELP } from "@/lib/storage/config";
import type { FileAsset } from "@/features/content/types";

function formatSize(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function CopyUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Copy URL"
      onClick={async () => {
        const absolute = url.startsWith("/") ? `${window.location.origin}${url}` : url;
        await navigator.clipboard.writeText(absolute).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}

export function FilesManager({ files, storageReady }: { files: FileAsset[]; storageReady: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [url, setUrl] = useState("");

  function upload(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    setNotice("");
    startTransition(async () => {
      const failures: string[] = [];
      for (const file of Array.from(list)) {
        try {
          const uploaded = await uploadImage("files", "library", file);
          const result = await recordFile({ src: uploaded.src, filename: file.name, mimeType: file.type, size: file.size });
          if (!result.ok) failures.push(`${file.name}: ${result.error}`);
        } catch (err) {
          failures.push(err instanceof Error ? err.message : `${file.name}: upload failed`);
        }
      }
      if (failures.length) setError(failures.join(" "));
      else setNotice("Upload complete.");
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    });
  }

  function addFromUrl() {
    setError("");
    setNotice("");
    startTransition(async () => {
      const result = await recordFile({ src: url.trim(), filename: "", mimeType: "", size: 0 });
      if (!result.ok) return setError(result.error);
      setUrl("");
      router.refresh();
    });
  }

  function remove(file: FileAsset) {
    if (!confirm(`Delete ${file.filename}? Pages or sections that use it will show a broken image.`)) return;
    startTransition(async () => {
      const result = await deleteFile(file.id);
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  }

  return (
    <>
      <FormMessage error={error} notice={notice} />
      {!storageReady && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {STORAGE_SETUP_HELP}
        </p>
      )}
      <AdminCard>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            className="hidden"
            onChange={(e) => upload(e.target.files)}
          />
          <Button type="button" onClick={() => inputRef.current?.click()} disabled={pending || !storageReady}>
            <Upload /> {pending ? "Working…" : "Upload files"}
          </Button>
          <div className="flex flex-1 gap-2">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Or add an image by URL (https://…)" />
            <Button type="button" variant="outline" onClick={addFromUrl} disabled={pending || !url.trim()}>
              Add
            </Button>
          </div>
        </div>
      </AdminCard>
      <AdminCard padded={false}>
        {files.length === 0 ? (
          <EmptyState heading="Upload and manage your files" description="Images you upload here can be used in pages, menus and theme sections." />
        ) : (
          <ul className="divide-y">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-4 py-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary hosts; next/image needs configured remotes */}
                <img src={file.src} alt={file.alt} className="size-10 shrink-0 rounded-md border object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatSize(file.size)}
                    {file.createdAt ? ` · ${new Date(file.createdAt).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <CopyUrlButton url={file.src} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${file.filename}`} onClick={() => remove(file)} disabled={pending}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </>
  );
}
