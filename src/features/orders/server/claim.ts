"use server";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getSessionUser } from "@/features/staff/server/access";
import { normalizeEmail } from "@/features/customers/server/repo";
import { getCheckoutSettings } from "@/features/settings/server/loaders";
import { isValidStatusToken, orderFromDoc, ordersCol } from "@/features/orders/server/repo";

/**
 * Links a guest order to the signed-in account. Needs the order's status key (only in the
 * confirmation email and thank-you page) and the same email the order was placed with.
 * The account email isn't verified at this point, so the key is the real proof.
 */
export async function claimOrderAction(orderId: unknown, key: unknown): Promise<{ ok: boolean }> {
  if (typeof orderId !== "string" || !/^[\w-]{1,128}$/.test(orderId) || typeof key !== "string") return { ok: false };
  if (!isAdminConfigured()) return { ok: false };
  const [user, checkout] = await Promise.all([getSessionUser(), getCheckoutSettings()]);
  if (!user?.email || checkout.customerAccounts === "disabled") return { ok: false };
  const email = normalizeEmail(user.email);

  const ref = ordersCol().doc(orderId);
  const ok = await getAdminDb().runTransaction(async (tx) => {
    const order = orderFromDoc(await tx.get(ref));
    if (!order?.email || !isValidStatusToken(order, key)) return false;
    if (normalizeEmail(order.email) !== email) return false;
    if (order.uid) return order.uid === user.uid;
    tx.update(ref, { uid: user.uid, updatedAt: new Date().toISOString() });
    return true;
  });
  return { ok };
}
