"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  activeThemeStyle,
  type ThemeStyle,
} from "@/features/themes/theme-styles";
import type { SettingValues } from "@/features/themes/types";

export function ThemeStylePicker({
  styles,
  settings,
  onApply,
}: {
  styles: ThemeStyle[];
  settings: SettingValues;
  onApply: (style: ThemeStyle) => void;
}) {
  const active = activeThemeStyle(settings, styles);

  function apply(style: ThemeStyle) {
    if (style.id === active) return;
    if (
      active === null &&
      !window.confirm(
        `Apply the ${style.name} style? It replaces your colours, fonts, buttons, product cards and layout settings. Your logo, social links and content stay. Nothing goes live until you save.`
      )
    )
      return;
    onApply(style);
  }

  return (
    <div className="border-b p-3">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <p className="text-sm font-semibold">Theme style</p>
        {active === null && (
          <span className="text-xs text-neutral-500">Customized</span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {styles.map((style) => {
          const p = style.preview;
          const selected = style.id === active;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => apply(style)}
              aria-pressed={selected}
              className={cn(
                "group relative overflow-hidden rounded-lg border text-left transition",
                selected
                  ? "border-neutral-900 ring-1 ring-neutral-900"
                  : "border-neutral-200 hover:border-neutral-400"
              )}
            >
              <span
                className="flex h-20 flex-col justify-between p-2.5"
                style={{ background: p.background, color: p.foreground }}
              >
                <span className="flex items-center justify-between">
                  <span
                    className="text-2xl leading-none"
                    style={{ fontFamily: p.headingFont }}
                  >
                    Aa
                  </span>
                  <span
                    className="size-3 rounded-full"
                    style={{ background: p.accent }}
                    aria-hidden
                  />
                </span>
                <span
                  className="self-start px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    background: p.button,
                    color: p.buttonText,
                    borderRadius: p.buttonRadius,
                    fontFamily: p.bodyFont,
                  }}
                >
                  Shop now
                </span>
              </span>
              <span className="block bg-white px-2.5 py-2">
                <span className="block text-xs font-semibold">
                  {style.name}
                </span>
                <span className="block text-[11px] leading-snug text-neutral-500">
                  {style.description}
                </span>
              </span>
              {selected && (
                <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-neutral-900 text-white">
                  <Check className="size-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 px-1 text-[11px] text-neutral-500">
        A style replaces colours, fonts, buttons, cards and layout. Your logo,
        social links and section content stay.
      </p>
    </div>
  );
}
