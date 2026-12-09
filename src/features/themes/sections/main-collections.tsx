import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { SCHEME_SETTING, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { listCollections, listProducts } from "@/features/products/server/storefront";
import { settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-collections",
  name: "Collections list page",
  templates: ["collections"],
  main: true,
  settings: [
    { type: "text", id: "heading", label: "Heading", default: "Collections" },
    SCHEME_SETTING,
    ...paddingSettings(32, 96),
  ],
  presets: [{ name: "Collections list page" }],
};

export async function Component({ section }: SectionProps) {
  const s = section.settings;
  const [collections, { total }] = await Promise.all([listCollections(), listProducts({ pageSize: 1 })]);
  return (
    <SectionShell settings={s}>
      <h1 className="h-display mb-10 md:mb-14">{settingText(s, "heading")}</h1>
      {collections.length === 0 ? (
        <p className="py-20 text-center text-muted-foreground">No collections yet.</p>
      ) : (
        <div className="grid gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection, index) => (
            <Link key={collection.id} href={`/collections/${collection.handle}`} className="group block">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--media-radius)] bg-muted">
                {collection.image && (
                  <Image
                    {...imageProps(collection.image.src)}
                    alt={collection.image.alt || collection.title}
                    fill
                    priority={index < 3}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                )}
              </div>
              <h2 className="h3 mt-5">{collection.title}</h2>
            </Link>
          ))}
          <Link href="/collections/all" className="group flex aspect-[4/5] flex-col justify-end rounded-[var(--media-radius)] bg-muted p-8">
            <span className="eyebrow">{total} products</span>
            <span className="h2 mt-3 group-hover:underline">Shop everything</span>
          </Link>
        </div>
      )}
    </SectionShell>
  );
}
