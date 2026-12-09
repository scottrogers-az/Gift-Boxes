"use client";

import { useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ProductMedia } from "@/features/products/types";
import { cn } from "@/lib/utils";

interface ProductGalleryProps {
  media: ProductMedia[];
  /** Shown first (the selected variant's image). */
  activeId: string | null;
  title: string;
  layout: "stacked" | "thumbnails";
  zoom: boolean;
}

export function ProductGallery({ media, activeId, title, layout, zoom }: ProductGalleryProps) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lastActive, setLastActive] = useState(activeId);
  if (lastActive !== activeId) {
    setLastActive(activeId);
    setChosenId(null);
  }

  const ordered = activeId
    ? [...media.filter((m) => m.id === activeId), ...media.filter((m) => m.id !== activeId)]
    : media;
  const main = media.find((m) => m.id === chosenId) ?? ordered[0];
  const openAt = (id: string) => zoom && setLightboxIndex(Math.max(0, ordered.findIndex((m) => m.id === id)));

  if (media.length === 0) return <div className="aspect-[4/5] rounded-[var(--media-radius)] bg-muted" />;

  return (
    <>
      {/* Mobile: swipeable strip */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Product images">
        {ordered.map((m, i) => (
          <button
            key={m.id}
            type="button"
            onClick={() => openAt(m.id)}
            className="relative aspect-[4/5] w-[86%] shrink-0 snap-center overflow-hidden rounded-[var(--media-radius)] bg-muted"
            aria-label={zoom ? `Zoom image ${i + 1} of ${ordered.length}` : undefined}
          >
            <Image {...imageProps(m.src)} alt={m.alt || title} fill priority={i === 0} className="object-cover" sizes="86vw" />
          </button>
        ))}
      </div>

      {layout === "stacked" ? (
        <div className="hidden grid-cols-2 gap-2 md:grid">
          {ordered.map((m, i) => (
            <MediaButton
              key={m.id}
              media={m}
              title={title}
              priority={i === 0}
              zoom={zoom}
              onOpen={() => openAt(m.id)}
              className={cn(i === 0 || ordered.length === 2 ? "col-span-2" : "col-span-1")}
            />
          ))}
        </div>
      ) : (
        <div className="hidden gap-3 md:flex">
          {ordered.length > 1 && (
            <div className="flex w-20 shrink-0 flex-col gap-2">
              {ordered.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setChosenId(m.id)}
                  aria-label={`Show ${m.alt || "image"}`}
                  aria-current={main?.id === m.id}
                  className={cn(
                    "relative aspect-[4/5] overflow-hidden rounded-md bg-muted transition",
                    main?.id === m.id ? "ring-1 ring-foreground ring-offset-2 ring-offset-background" : "opacity-70 hover:opacity-100",
                  )}
                >
                  <Image {...imageProps(m.src)} alt="" fill className="object-cover" sizes="80px" />
                </button>
              ))}
            </div>
          )}
          {main && (
            <MediaButton media={main} title={title} priority zoom={zoom} onOpen={() => openAt(main.id)} className="flex-1" />
          )}
        </div>
      )}

      {zoom && (
        <Dialog open={lightboxIndex !== null} onOpenChange={(open) => !open && setLightboxIndex(null)}>
          <DialogContent className="h-[100dvh] max-h-none w-screen max-w-none overflow-y-auto rounded-none border-0 bg-background p-0 sm:max-w-none">
            <DialogTitle className="sr-only">{title} images</DialogTitle>
            <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-14">
              {ordered.map((m, i) => (
                <ZoomableImage key={m.id} media={m} title={title} autoFocus={i === lightboxIndex} />
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function MediaButton({
  media,
  title,
  priority,
  zoom,
  onOpen,
  className,
}: {
  media: ProductMedia;
  title: string;
  priority?: boolean;
  zoom: boolean;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!zoom}
      className={cn(
        "group/media relative aspect-[4/5] overflow-hidden rounded-[var(--media-radius)] bg-muted disabled:cursor-default",
        zoom && "cursor-zoom-in",
        className,
      )}
      aria-label={zoom ? `Open ${media.alt || title} in zoom view` : undefined}
    >
      <Image
        {...imageProps(media.src)}
        alt={media.alt || title}
        fill
        priority={priority}
        className="object-cover"
        sizes="(max-width: 1024px) 60vw, 50vw"
      />
      {zoom && (
        <span className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-background/85 opacity-0 transition-opacity group-hover/media:opacity-100">
          <ZoomIn className="size-4" />
        </span>
      )}
    </button>
  );
}

function ZoomableImage({ media, title, autoFocus }: { media: ProductMedia; title: string; autoFocus: boolean }) {
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  return (
    <button
      type="button"
      ref={(el) => {
        if (el && autoFocus) el.scrollIntoView({ block: "center" });
      }}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setOrigin(`${((e.clientX - rect.left) / rect.width) * 100}% ${((e.clientY - rect.top) / rect.height) * 100}%`);
        setZoomed((z) => !z);
      }}
      onMouseMove={(e) => {
        if (!zoomed) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setOrigin(`${((e.clientX - rect.left) / rect.width) * 100}% ${((e.clientY - rect.top) / rect.height) * 100}%`);
      }}
      aria-label={zoomed ? "Zoom out" : "Zoom in"}
      className={cn("relative aspect-[4/5] w-full overflow-hidden bg-muted", zoomed ? "cursor-zoom-out" : "cursor-zoom-in")}
    >
      <Image
        {...imageProps(media.src)}
        alt={media.alt || title}
        fill
        className="object-cover transition-transform duration-300"
        style={{ transform: zoomed ? "scale(2.2)" : "scale(1)", transformOrigin: origin }}
        sizes="(max-width: 1024px) 100vw, 900px"
      />
    </button>
  );
}
