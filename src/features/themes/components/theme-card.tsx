import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ExternalLink, Paintbrush } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { settingText } from "@/features/themes/settings";
import { schemeColorKey } from "@/features/themes/theme-settings";
import type { Theme } from "@/features/themes/types";

export const THEME_EDITOR_PATH = "/admin/online-store/themes/meridian/editor";

function heroImage(theme: Theme): string {
  for (const section of theme.templates.index.sections) {
    const own = settingText(section.settings, "image");
    if (own) return own;
    const slide = section.blocks.find((b) => settingText(b.settings, "image"));
    if (slide) return settingText(slide.settings, "image");
  }
  return "/sample/lifestyle/hero-outdoors.webp";
}

function formatSaved(iso: string | null): string {
  if (!iso) return "Using the default Bottle Store setup";
  const date = new Date(iso);
  return `Last saved ${date.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}`;
}

/** The live theme with its Customize action, Shopify's "Current theme" card. */
export function CurrentThemeCard({ theme, storeName, storeHref }: { theme: Theme; storeName: string; storeHref: string }) {
  const s = theme.settings;
  const swatches = ["background", "foreground", "accent", "button"] as const;
  return (
    <AdminCard padded={false}>
      <div className="grid gap-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="relative aspect-[16/10] overflow-hidden bg-neutral-200 md:aspect-auto md:min-h-[240px]">
          <Image {...imageProps(heroImage(theme))} alt="" fill sizes="(max-width: 768px) 100vw, 480px" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-transparent" />
          <p className="absolute bottom-4 left-5 font-heading text-2xl text-white">{storeName}</p>
        </div>
        <div className="flex flex-col gap-4 p-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">{theme.name}</h2>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">Current theme</span>
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">{formatSaved(theme.updatedAt)}</p>
          </div>
          <div className="flex items-center gap-1.5" aria-label="Colour scheme 1">
            {swatches.map((role) => (
              <span
                key={role}
                className="size-6 rounded-full ring-1 ring-black/10"
                style={{ background: settingText(s, schemeColorKey("scheme-1", role)) }}
                title={role}
              />
            ))}
          </div>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button render={<Link href={THEME_EDITOR_PATH} />} nativeButton={false}>
              <Paintbrush /> Customize
            </Button>
            <Button render={<a href={storeHref} target="_blank" rel="noopener noreferrer" />} nativeButton={false} variant="outline">
              <ExternalLink /> View store
            </Button>
          </div>
        </div>
      </div>
    </AdminCard>
  );
}
