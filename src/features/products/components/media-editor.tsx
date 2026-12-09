"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { GripVertical, ImagePlus, Link2, Trash2 } from "lucide-react";
import { uploadImage } from "@/lib/storage/client";
import { ACCEPTED_IMAGE_TYPES, STORAGE_SETUP_HELP, type StorageFolder } from "@/lib/storage/config";
import { newId } from "@/features/products/handle";
import type { ProductMedia } from "@/features/products/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "./form-fields";
import { cn } from "@/lib/utils";

interface MediaEditorProps {
  media: ProductMedia[];
  onChange: (media: ProductMedia[]) => void;
  storageConfigured: boolean;
  folder: StorageFolder;
  ownerId: string;
  max?: number;
}

export function MediaEditor({
  media,
  onChange,
  storageConfigured,
  folder,
  ownerId,
  max = 50,
}: MediaEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [editing, setEditing] = useState<ProductMedia | null>(null);
  const latest = useRef(media);
  latest.current = media;
  const full = media.length >= max;

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const list = Array.from(files).slice(0, Math.max(0, max - media.length));
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        const uploaded = await uploadImage(folder, ownerId, file);
        const item: ProductMedia = { id: newId(), alt: "", ...uploaded };
        const next = max === 1 ? [item] : [...latest.current, item];
        latest.current = next;
        onChange(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function move(fromId: string, toId: string) {
    if (fromId === toId) return;
    const next = [...media];
    const from = next.findIndex((m) => m.id === fromId);
    const to = next.findIndex((m) => m.id === toId);
    if (from === -1 || to === -1) return;
    next.splice(to, 0, next.splice(from, 1)[0]);
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {media.length > 0 && (
        <ul className={cn("grid gap-2", max === 1 ? "grid-cols-1" : "grid-cols-3 sm:grid-cols-4")}>
          {media.map((item, index) => (
            <li
              key={item.id}
              draggable={max > 1}
              onDragStart={() => setDragId(item.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId) move(dragId, item.id);
              }}
              className={cn(
                "group relative aspect-square overflow-hidden rounded-lg border bg-neutral-50 dark:bg-neutral-900",
                index === 0 && max > 1 && "col-span-2 row-span-2",
                dragId === item.id && "opacity-50",
              )}
            >
              <Image
                {...imageProps(item.src)}
                alt={item.alt}
                fill
                className="object-cover"
                sizes={index === 0 ? "320px" : "160px"}
              />
              <div className="absolute inset-x-0 top-0 flex justify-between p-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                {max > 1 ? (
                  <span className="flex size-7 cursor-grab items-center justify-center rounded-md bg-background/90 shadow-sm">
                    <GripVertical className="size-4" />
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => onChange(media.filter((m) => m.id !== item.id))}
                  className="flex size-7 items-center justify-center rounded-md bg-background/90 text-destructive shadow-sm"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEditing(item)}
                className={cn(
                  "absolute inset-x-1.5 bottom-1.5 truncate rounded-md bg-background/90 px-2 py-1 text-left text-xs shadow-sm opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                  !item.alt && "text-muted-foreground",
                )}
              >
                {item.alt || "Add alt text"}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center">
          <div className="flex flex-wrap justify-center gap-2">
            {storageConfigured && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading > 0}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus />
                {uploading > 0 ? "Uploading…" : max === 1 ? "Upload image" : "Upload new"}
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setUrlOpen(true)}>
              <Link2 />
              Add from URL
            </Button>
          </div>
          {storageConfigured ? (
            <p className="text-xs text-muted-foreground">JPG, PNG, WebP, GIF or AVIF up to 10 MB</p>
          ) : (
            <p className="max-w-sm text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Upgrade to Blaze to upload images.</span>{" "}
              {STORAGE_SETUP_HELP}
            </p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            multiple={max > 1}
            hidden
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}

      <AddFromUrlDialog
        open={urlOpen}
        onOpenChange={setUrlOpen}
        onAdd={(src, alt) => {
          const item = { id: newId(), src, alt };
          onChange(max === 1 ? [item] : [...media, item]);
        }}
      />
      <AltTextDialog
        item={editing}
        onClose={() => setEditing(null)}
        onSave={(alt) => {
          if (!editing) return;
          onChange(media.map((m) => (m.id === editing.id ? { ...m, alt } : m)));
          setEditing(null);
        }}
      />
    </div>
  );
}

function AddFromUrlDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (src: string, alt: string) => void;
}) {
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const valid = /^https:\/\/\S+$/i.test(src.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add image from URL</DialogTitle>
        </DialogHeader>
        <Field label="Image URL" htmlFor="media-url" help="Must start with https://">
          <Input id="media-url" value={src} onChange={(e) => setSrc(e.target.value)} placeholder="https://" />
        </Field>
        <Field label="Alt text" htmlFor="media-url-alt">
          <Input id="media-url-alt" value={alt} onChange={(e) => setAlt(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!valid}
            onClick={() => {
              onAdd(src.trim(), alt.trim());
              setSrc("");
              setAlt("");
              onOpenChange(false);
            }}
          >
            Add image
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AltTextDialog({
  item,
  onClose,
  onSave,
}: {
  item: ProductMedia | null;
  onClose: () => void;
  onSave: (alt: string) => void;
}) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {item && <AltTextForm key={item.id} initial={item.alt} onCancel={onClose} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function AltTextForm({
  initial,
  onCancel,
  onSave,
}: {
  initial: string;
  onCancel: () => void;
  onSave: (alt: string) => void;
}) {
  const [alt, setAlt] = useState(initial);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Alt text</DialogTitle>
      </DialogHeader>
      <Field label="Describe the image for screen readers and search engines" htmlFor="media-alt">
        <Input id="media-alt" value={alt} onChange={(e) => setAlt(e.target.value)} autoFocus />
      </Field>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave(alt.trim())}>Save</Button>
      </DialogFooter>
    </>
  );
}
