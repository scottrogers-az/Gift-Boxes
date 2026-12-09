"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { useCurrency } from "@/context/currency-context";
import { currencyExponent, fromMinor, toMinor, type MinorUnits } from "@/lib/money";
import { cn } from "@/lib/utils";

function display(minor: MinorUnits | null, currency: string): string {
  return minor === null ? "" : fromMinor(minor, currency).toFixed(currencyExponent(currency));
}

function parseMoney(text: string, currency: string): MinorUnits | null {
  const cleaned = text.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? toMinor(n, currency) : null;
}

/**
 * Decimal field that reports integer minor units as you type (null when empty) and tidies
 * the text on blur. Uses the store currency unless `currency` is given.
 */
export function MoneyInput({
  id,
  value,
  onChange,
  currency: currencyProp,
  placeholder,
  className,
  disabled,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: MinorUnits | null;
  onChange: (value: MinorUnits | null) => void;
  currency?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const storeCurrency = useCurrency();
  const currency = currencyProp ?? storeCurrency;
  const [text, setText] = useState(display(value, currency));

  useEffect(() => {
    setText((current) => (parseMoney(current, currency) === value ? current : display(value, currency)));
  }, [value, currency]);

  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-muted-foreground">
        {currency}
      </span>
      <Input
        id={id}
        inputMode="decimal"
        aria-label={ariaLabel}
        value={text}
        disabled={disabled}
        placeholder={placeholder ?? (0).toFixed(currencyExponent(currency))}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseMoney(e.target.value, currency));
        }}
        onBlur={() => setText(display(parseMoney(text, currency), currency))}
        className="pl-11"
      />
    </div>
  );
}
