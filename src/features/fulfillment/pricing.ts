export const DEFAULT_MARKUP = 2.5;

/** Cost x markup in minor units, rounded up to the next .99. */
export function markedUpPrice(cost: number, markup: number): number {
  return Math.max(99, Math.ceil((cost * markup) / 100) * 100 - 1);
}

export function clampMarkup(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(value, 1), 20) : DEFAULT_MARKUP;
}
