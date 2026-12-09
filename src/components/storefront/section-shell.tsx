import { schemeClass } from "@/features/themes/css";
import { settingNumber, settingText } from "@/features/themes/settings";
import type { SettingDef, SettingValues } from "@/features/themes/types";
import { cn } from "@/lib/utils";

export const SCHEME_SETTING = {
  type: "color_scheme",
  id: "color_scheme",
  label: "Color scheme",
  default: "scheme-1",
} as const satisfies SettingDef;

export function paddingSettings(top = 64, bottom = 64): SettingDef[] {
  return [
    { type: "range", id: "padding_top", label: "Top padding", min: 0, max: 160, step: 4, unit: "px", default: top },
    { type: "range", id: "padding_bottom", label: "Bottom padding", min: 0, max: 160, step: 4, unit: "px", default: bottom },
  ];
}

/** A full-bleed section in its colour scheme with the section's padding settings. */
export function SectionShell({
  settings,
  className,
  innerClassName,
  fullWidth = false,
  as: Tag = "section",
  label,
  children,
}: {
  settings: SettingValues;
  className?: string;
  innerClassName?: string;
  fullWidth?: boolean;
  as?: "section" | "div" | "footer" | "aside";
  label?: string;
  children: React.ReactNode;
}) {
  const style = {
    paddingTop: `${settingNumber(settings, "padding_top", 0)}px`,
    paddingBottom: `${settingNumber(settings, "padding_bottom", 0)}px`,
  };
  return (
    <Tag className={cn(schemeClass(settingText(settings, "color_scheme")), className)} style={style} aria-label={label}>
      <div className={cn(!fullWidth && "page-width", innerClassName)}>{children}</div>
    </Tag>
  );
}

export function SectionHeading({
  eyebrow,
  heading,
  align = "left",
  action,
}: {
  eyebrow?: string;
  heading?: string;
  align?: "left" | "center";
  action?: React.ReactNode;
}) {
  if (!eyebrow && !heading && !action) return null;
  return (
    <div
      className={cn(
        "mb-8 flex gap-4 md:mb-12",
        align === "center" ? "flex-col items-center text-center" : "flex-wrap items-end justify-between",
      )}
    >
      <div className={cn(align === "center" && "max-w-2xl")}>
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        {heading && <h2 className="h2">{heading}</h2>}
      </div>
      {action}
    </div>
  );
}
