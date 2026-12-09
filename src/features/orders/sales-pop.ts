/** Public, anonymised `salesPopFeed/{orderId}` entry behind the storefront sales-pop toast. */
export interface SalesPopEntry {
  id: string;
  /** First name plus last initial, e.g. "Liam T." */
  buyer: string;
  city: string | null;
  productTitle: string;
  productImage: string | null;
  createdAt: string;
  source: "order" | "seed";
}

export const SALES_POP_FEED = "salesPopFeed";

export function anonymisedBuyer(firstName: string | null, lastName: string | null): string {
  const first = firstName?.trim();
  if (!first) return "Someone";
  const initial = lastName?.trim()[0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}
