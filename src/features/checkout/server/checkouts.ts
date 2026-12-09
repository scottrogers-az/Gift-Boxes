import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import type { Checkout } from "@/features/checkout/types";

export const CHECKOUTS = "checkouts";

export function checkoutsCol() {
  return getAdminDb().collection(CHECKOUTS);
}

export function newCheckoutId(): string {
  return checkoutsCol().doc().id;
}

export async function createCheckout(checkout: Checkout): Promise<void> {
  await checkoutsCol().doc(checkout.id).create(checkout);
}

export async function setCheckoutSession(id: string, stripeSessionId: string): Promise<void> {
  await checkoutsCol().doc(id).update({ stripeSessionId });
}

export async function getCheckout(id: string): Promise<Checkout | null> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return null;
  const snap = await checkoutsCol().doc(id).get();
  return snap.exists ? ({ ...(snap.data() as Checkout), id: snap.id }) : null;
}
