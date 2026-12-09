"use server";

import { getAdminDb } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";

interface GoogleReview {
  authorAttribution?: { displayName?: string };
  rating?: number;
  text?: { text?: string };
}

export async function importGoogleReviews(
  placeId: string
): Promise<{ imported: number; error?: string }> {
  await requirePermission("marketing");
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;

  if (!apiKey) {
    return { imported: 0, error: "GOOGLE_PLACES_API_KEY not configured in .env.local" };
  }

  if (typeof placeId !== "string" || !placeId.trim()) {
    return { imported: 0, error: "Place ID is required" };
  }

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId.trim())}?fields=reviews&key=${apiKey}`,
      { cache: "no-store" }
    );

    if (!res.ok) {
      const body = await res.text();
      return { imported: 0, error: `Google API error (${res.status}): ${body}` };
    }

    const data = await res.json();
    const reviews: GoogleReview[] = data.reviews ?? [];

    if (reviews.length === 0) {
      return { imported: 0, error: "No reviews found for this Place ID" };
    }

    const db = getAdminDb();
    const reviewsRef = db.collection("reviews");

    const existing = await reviewsRef.where("source", "==", "google").get();
    const existingNames = new Set(
      existing.docs.map((d) => d.data().authorName)
    );

    let imported = 0;

    for (const review of reviews) {
      const authorName = review.authorAttribution?.displayName ?? "Google User";
      const body = review.text?.text ?? "";
      const rating = review.rating ?? 5;

      if (existingNames.has(authorName)) continue;
      if (!body.trim()) continue;

      await reviewsRef.add({
        productId: null,
        authorName,
        authorEmail: null,
        rating,
        body,
        source: "google",
        status: "pending",
        featured: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      imported++;
    }

    return { imported };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return { imported: 0, error: message };
  }
}
