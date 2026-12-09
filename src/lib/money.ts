/** Integer amount in the currency's minor unit (cents for USD, yen for JPY). */
export type MinorUnits = number;

export interface Money {
  amount: MinorUnits;
  currencyCode: string;
}

const DEFAULT_CURRENCY = "USD";

export function currencyExponent(currencyCode: string = DEFAULT_CURRENCY): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency: currencyCode })
        .resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function toMinor(decimal: number, currencyCode: string = DEFAULT_CURRENCY): MinorUnits {
  return Math.round(decimal * 10 ** currencyExponent(currencyCode));
}

export function fromMinor(minor: MinorUnits, currencyCode: string = DEFAULT_CURRENCY): number {
  return minor / 10 ** currencyExponent(currencyCode);
}

export function formatMoney(
  minor: MinorUnits,
  currencyCode: string = DEFAULT_CURRENCY,
  locale?: string,
): string {
  const value = fromMinor(minor, currencyCode);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
    }).format(value);
  } catch {
    return `${value.toFixed(currencyExponent(currencyCode))} ${currencyCode}`;
  }
}
