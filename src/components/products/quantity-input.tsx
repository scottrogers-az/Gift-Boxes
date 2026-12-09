"use client";

import { Minus, Plus } from "lucide-react";

export function QuantityInput({
  value,
  onChange,
  max = 99,
  label = "Quantity",
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  label?: string;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="inline-flex h-11 items-center rounded-[var(--button-radius,999px)] border border-input">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, value - 1))}
          className="flex h-full w-11 items-center justify-center rounded-l-[inherit] transition-colors hover:bg-muted"
          aria-label="Decrease quantity"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="flex h-full w-10 items-center justify-center text-sm tabular-nums" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-full w-11 items-center justify-center rounded-r-[inherit] transition-colors hover:bg-muted"
          aria-label="Increase quantity"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
