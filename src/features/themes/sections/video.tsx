import { SCHEME_SETTING, SectionHeading, SectionShell, paddingSettings } from "@/components/storefront/section-shell";
import { settingBool, settingText } from "@/features/themes/settings";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "video",
  name: "Video",
  settings: [
    { type: "text", id: "heading", label: "Heading" },
    { type: "url", id: "video_url", label: "YouTube or Vimeo URL", placeholder: "https://www.youtube.com/watch?v=…" },
    { type: "text", id: "description", label: "Video description", info: "For screen readers.", default: "Video" },
    { type: "checkbox", id: "full_width", label: "Full width", default: false },
    SCHEME_SETTING,
    ...paddingSettings(),
  ],
  presets: [{ name: "Video" }],
};

/** Embed URL for a YouTube or Vimeo link; anything else is ignored. */
function videoEmbedUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  let youtubeId: string | null = null;
  if (host === "youtu.be") youtubeId = url.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    youtubeId = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? null;
  }
  if (youtubeId && /^[\w-]{6,20}$/.test(youtubeId)) return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`;
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.match(/(\d{6,12})/)?.[1];
    if (id) return `https://player.vimeo.com/video/${id}`;
  }
  return null;
}

export function Component({ section }: SectionProps) {
  const s = section.settings;
  const src = videoEmbedUrl(settingText(s, "video_url"));
  return (
    <SectionShell settings={s} fullWidth={settingBool(s, "full_width")}>
      {settingText(s, "heading") && (
        <div className={settingBool(s, "full_width") ? "page-width" : undefined}>
          <SectionHeading heading={settingText(s, "heading")} />
        </div>
      )}
      <div className="relative aspect-video overflow-hidden rounded-[var(--media-radius)] bg-muted">
        {src ? (
          <iframe
            src={src}
            title={settingText(s, "description") || "Video"}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-muted-foreground">Add a YouTube or Vimeo link</div>
        )}
      </div>
    </SectionShell>
  );
}
