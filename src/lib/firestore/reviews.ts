import {
  collection,
  doc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  type Timestamp,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import type { ReviewDoc } from "@/types";

const COLLECTION = "reviews";
const CONTACTS = "reviewContacts";

function createdAtMillis(review: ReviewDoc): number {
  const value = review.createdAt as unknown;
  if (value instanceof Date) return value.getTime();
  if (value && typeof (value as Timestamp).toMillis === "function") return (value as Timestamp).toMillis();
  return 0;
}

// firestore.rules only let visitors read approved reviews, so the query must filter on status.
// Sorting here avoids needing a composite index.
export async function getApprovedReviews(): Promise<ReviewDoc[]> {
  const q = query(collection(getFirebaseDb(), COLLECTION), where("status", "==", "approved"));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }) as ReviewDoc)
    .sort((a, b) => createdAtMillis(b) - createdAtMillis(a));
}

export async function getFeaturedReviews(max = 6): Promise<ReviewDoc[]> {
  return (await getApprovedReviews()).filter((r) => r.featured).slice(0, max);
}

/** Staff only: every review plus the reviewer emails kept in `reviewContacts`. */
export async function getAllReviews(): Promise<ReviewDoc[]> {
  const db = getFirebaseDb();
  const [reviews, contacts] = await Promise.all([
    getDocs(query(collection(db, COLLECTION), orderBy("createdAt", "desc"))),
    getDocs(collection(db, CONTACTS)),
  ]);
  const emails = new Map(contacts.docs.map((d) => [d.id, d.get("email") as string | undefined]));
  return reviews.docs.map((d) => {
    const review = { id: d.id, ...d.data() } as ReviewDoc;
    return { ...review, authorEmail: emails.get(d.id) ?? review.authorEmail ?? null };
  });
}

export interface RatingSummary {
  average: number;
  count: number;
}

/** Aggregate approved reviews into per-product rating summaries. */
export async function getRatingSummaries(): Promise<Record<string, RatingSummary>> {
  try {
    const reviews = await getApprovedReviews();
    const summary: Record<string, { sum: number; count: number }> = {};
    for (const r of reviews) {
      if (!r.productId) continue;
      const entry = summary[r.productId] ?? { sum: 0, count: 0 };
      entry.sum += r.rating;
      entry.count += 1;
      summary[r.productId] = entry;
    }
    const out: Record<string, RatingSummary> = {};
    for (const [pid, { sum, count }] of Object.entries(summary)) {
      out[pid] = { average: count === 0 ? 0 : sum / count, count };
    }
    return out;
  } catch {
    return {};
  }
}

export async function updateReview(
  id: string,
  data: Partial<Omit<ReviewDoc, "id" | "createdAt">>
): Promise<void> {
  const ref = doc(getFirebaseDb(), COLLECTION, id);
  await updateDoc(ref, {
    ...data,
    updatedAt: new Date(),
  });
}

export async function deleteReview(id: string): Promise<void> {
  const db = getFirebaseDb();
  await Promise.all([deleteDoc(doc(db, COLLECTION, id)), deleteDoc(doc(db, CONTACTS, id))]);
}
