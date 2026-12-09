import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { listCollections } from "@/features/products/server/storefront";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const schema: SectionSchema = {
  type: "collection-list",
  name: "Collection list",
  settings: [
    { type: "text", id: "eyebrow", label: "Subheading" },
    { type: "text", id: "heading", label: "Heading", default: "Shop by category" },
    { type: "range", id: "columns", label: "Columns on desktop", min: 2, max: 4, step: 1, default: 3 },
    {
      type: "select",
      id: "image_ratio",
      label: "Image ratio",
      options: [
        { value: "portrait", label: "Portrait" },
        { value: "square", label: "Square" },
      ],
      default: "portrait",
    },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  blocks: [{ type: "collection", name: "Collection", settings: [{ type: "collection", id: "collection", label: "Collection" }] }],
  maxBlocks: 8,
  presets: [{ name: "Collection list", blocks: [{ type: "collection" }, { type: "collection" }, { type: "collection" }] }],
};

const COLUMNS: Record<number, string> = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4" };

export async function Component({ section }: SectionProps) {
  const s = section.settings;
  const all = await listCollections();
  const chosen = section.blocks
    .filter((b) => !b.disabled)
    .map((b) => all.find((c) => c.handle === settingText(b.settings, "collection")))
    .filter((c) => c !== undefined);
  const collections = chosen.length ? chosen : all.slice(0, settingNumber(s, "columns", 3));
  if (collections.length === 0) return null;

  return (
    <SectionShell settings={s}>
      <SectionHeading eyebrow={settingText(s, "eyebrow")} heading={settingText(s, "heading")} />
      <div className={cn("grid grid-cols-2 gap-3 md:gap-5", COLUMNS[settingNumber(s, "columns", 3)])}>
        {collections.map((collection) => (
          <Link key={collection.id} href={`/collections/${collection.handle}`} className="group block">
            <div
              className={cn(
                "relative overflow-hidden rounded-[var(--media-radius)] bg-muted",
                settingText(s, "image_ratio") === "square" ? "aspect-square" : "aspect-[4/5]",
              )}
            >
              {collection.image && (
                <Image
                  {...imageProps(collection.image.src)}
                  alt={collection.image.alt || collection.title}
                  fill
                  sizes="(max-width: 768px) 50vw, 33vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <h3 className="h4">{collection.title}</h3>
              <ArrowUpRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </Link>
        ))}
      </div>
    </SectionShell>
  );
}
