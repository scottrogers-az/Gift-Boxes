"use client";

import type { ProductOption } from "@/features/products/types";
import { cn } from "@/lib/utils";
import { swatchColor } from "./swatch";

interface VariantPickerProps {
  options: ProductOption[];
  values: string[];
  onSelect: (index: number, value: string) => void;
  isValueAvailable: (index: number, value: string) => boolean;
  /** "swatch" shows colour options as colour circles. */
  colorStyle?: "swatch" | "pill";
}

export function VariantPicker({ options, values, onSelect, isValueAvailable, colorStyle = "swatch" }: VariantPickerProps) {
  if (options.length === 0) return null;

  return (
    <div className="space-y-6">
      {options.map((option, index) => {
        const isColor = colorStyle === "swatch" && /^colou?r$/i.test(option.name.trim());
        return (
          <fieldset key={option.name} className="space-y-3">
            <legend className="text-sm">
              <span className="font-medium">{option.name}</span>
              {values[index] && <span className="ml-2 text-muted-foreground">{values[index]}</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {option.values.map((value) => {
                const selected = values[index] === value;
                const available = isValueAvailable(index, value);
                const color = isColor ? swatchColor(value) : null;
                if (color) {
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => onSelect(index, value)}
                      aria-pressed={selected}
                      aria-label={`${value}${available ? "" : " (sold out)"}`}
                      title={value}
                      className={cn(
                        "relative size-9 rounded-full border border-border ring-offset-[3px] ring-offset-background transition",
                        selected ? "ring-1 ring-foreground" : "hover:ring-1 hover:ring-foreground/40",
                        !available &&
                          "after:absolute after:inset-0 after:m-auto after:h-px after:w-[130%] after:-translate-x-[12%] after:rotate-45 after:bg-foreground/60",
                      )}
                      style={{ background: color }}
                    />
                  );
                }
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onSelect(index, value)}
                    aria-pressed={selected}
                    className={cn(
                      "min-w-12 rounded-[var(--button-radius,999px)] border px-4 py-2 text-sm transition-colors",
                      selected
                        ? "border-foreground bg-foreground text-background"
                        : "border-input hover:border-foreground",
                      !available && "text-muted-foreground line-through decoration-1",
                      !available && selected && "text-background/70",
                    )}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
