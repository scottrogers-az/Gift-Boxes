import { AnnouncementBar, type Announcement } from "@/components/storefront/announcement-bar";
import { SCHEME_SETTING } from "@/components/storefront/section-shell";
import { schemeClass } from "@/features/themes/css";
import { themeHref } from "@/features/themes/links";
import { settingNumber, settingText } from "@/features/themes/settings";
import { bannerSettingsDoc } from "@/features/themes/server/banner";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "announcement-bar",
  name: "Announcement bar",
  groups: ["header"],
  settings: [
    {
      type: "select",
      id: "source",
      label: "Content",
      options: [
        { value: "marketing", label: "Marketing → Announcement banner" },
        { value: "blocks", label: "Announcements below" },
      ],
      default: "marketing",
      info: "Marketing keeps the banner (with its countdown) editable from Marketing.",
    },
    { ...SCHEME_SETTING, default: "scheme-4" },
    { type: "range", id: "rotate_seconds", label: "Change every", min: 0, max: 10, step: 1, unit: "s", default: 5 },
  ],
  blocks: [
    {
      type: "announcement",
      name: "Announcement",
      settings: [
        { type: "text", id: "text", label: "Text", default: "Free shipping on orders over $50" },
        { type: "url", id: "link", label: "Link" },
        { type: "text", id: "link_label", label: "Link label" },
      ],
    },
  ],
  maxBlocks: 6,
  presets: [{ name: "Announcement bar", blocks: [{ type: "announcement" }] }],
};

export async function Component({ section }: SectionProps) {
  const s = section.settings;
  let announcements: Announcement[];
  let countdownEndsAt = "";

  if (settingText(s, "source") === "marketing") {
    const banner = await bannerSettingsDoc.load();
    if (!banner.enabled || !banner.message.trim()) return null;
    announcements = [{ text: banner.message, href: themeHref(banner.linkUrl), linkLabel: banner.linkLabel }];
    if (banner.countdownEnabled) countdownEndsAt = banner.countdownEndsAt;
  } else {
    announcements = section.blocks
      .filter((b) => !b.disabled && settingText(b.settings, "text"))
      .map((b) => ({
        text: settingText(b.settings, "text"),
        href: themeHref(b.settings.link),
        linkLabel: settingText(b.settings, "link_label"),
      }));
  }
  if (announcements.length === 0) return null;

  return (
    <div className={schemeClass(s.color_scheme)}>
      <AnnouncementBar
        announcements={announcements}
        countdownEndsAt={countdownEndsAt}
        rotateSeconds={settingNumber(s, "rotate_seconds", 5)}
      />
    </div>
  );
}
