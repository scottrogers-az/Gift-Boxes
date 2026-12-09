/** A guest order to link to the account being created or signed into. */
export interface OrderClaim {
  orderId: string;
  key: string;
}

/** Query string that carries a claim (and the order page to land on) between /signup and /login. */
export function claimQuery(claim: OrderClaim | null | undefined): string {
  if (!claim) return "";
  return `?${new URLSearchParams({
    order: claim.orderId,
    key: claim.key,
    redirect: `/account/orders/${claim.orderId}`,
  })}`;
}
