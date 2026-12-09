export const CURRENCY_OPTIONS = [
  "USD", "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK",
  "HUF", "SGD", "HKD", "INR", "MXN", "BRL", "ZAR", "AED", "ILS", "KRW", "CNY", "THB", "MYR", "PHP", "IDR",
].map((code) => {
  let label = code;
  try {
    label = `${new Intl.DisplayNames(["en"], { type: "currency" }).of(code)} (${code})`;
  } catch {}
  return { value: code, label };
});

const FALLBACK_TIMEZONES = [
  "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago",
  "America/New_York", "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Johannesburg",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "UTC",
];

export function timezoneOptions(current: string): { value: string; label: string }[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const zones = intl.supportedValuesOf?.("timeZone") ?? FALLBACK_TIMEZONES;
  const all = zones.includes(current) ? zones : [current, ...zones];
  return all.map((z) => ({ value: z, label: z.replace(/_/g, " ") }));
}
