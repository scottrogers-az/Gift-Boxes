export const FIRST_ORDER_NUMBER = 1001;

/** Shopify's order display name: prefix + number + suffix, e.g. "#1001". */
export function formatOrderName(orderNumber: number, prefix: string, suffix: string): string {
  return `${prefix}${orderNumber}${suffix}`;
}
