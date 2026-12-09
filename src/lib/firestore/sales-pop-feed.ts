import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { SALES_POP_FEED, type SalesPopEntry } from "@/features/orders/sales-pop";

/** Public, anonymised feed (rules allow reads); orders themselves are staff-only. */
export async function getSalesPopFeed(max = 10): Promise<SalesPopEntry[]> {
  const snap = await getDocs(query(collection(getFirebaseDb(), SALES_POP_FEED), orderBy("createdAt", "desc"), limit(max)));
  return snap.docs.map((d) => ({ ...(d.data() as Omit<SalesPopEntry, "id">), id: d.id }));
}
