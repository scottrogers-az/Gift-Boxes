import { doc, setDoc, getDocs, collection } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";

const SEED_REVIEWS = [
  {
    id: "seed-review-jessica",
    productId: null,
    authorName: "Jessica M.",
    authorEmail: null,
    rating: 5,
    body: "I've tried so many water bottles and this is the one. Keeps my coffee hot for my entire commute and it looks amazing on my desk.",
    source: "seed" as const,
    status: "approved" as const,
    featured: true,
  },
  {
    id: "seed-review-david",
    productId: null,
    authorName: "David K.",
    authorEmail: null,
    rating: 5,
    body: "Took the Alpine Flask on a 3-day hike. Ice-cold water on day two in 90-degree heat. Absolute game changer.",
    source: "seed" as const,
    status: "approved" as const,
    featured: true,
  },
  {
    id: "seed-review-priya",
    productId: null,
    authorName: "Priya S.",
    authorEmail: null,
    rating: 5,
    body: "Finally a bottle that doesn't leak in my bag! The design is so sleek too. I've already bought one for my sister.",
    source: "seed" as const,
    status: "approved" as const,
    featured: true,
  },
];

export async function seedReviews(): Promise<{ seeded: number; skipped: boolean }> {
  const db = getFirebaseDb();
  const snapshot = await getDocs(collection(db, "reviews"));

  if (!snapshot.empty) {
    return { seeded: 0, skipped: true };
  }

  for (const review of SEED_REVIEWS) {
    const { id, ...data } = review;
    await setDoc(doc(db, "reviews", id), {
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  return { seeded: SEED_REVIEWS.length, skipped: false };
}
