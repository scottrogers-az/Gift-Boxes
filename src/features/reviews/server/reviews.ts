import "server-only";

import { createHash } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { verifyEmailLink } from "@/lib/signed-link";
import { getOrder } from "@/features/orders/server/repo";
import type { Order } from "@/features/orders/types";
import { getReviewRequestSettings } from "@/features/not-plugins/server/settings";

export const REVIEWS_TAG = "reviews";

export interface PublicReview {
  id: string;
  authorName: string;
  rating: number;
  body: string;
  verified: boolean;
  createdAt: string;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const ts = value as { toDate?: () => Date } | null;
  return typeof ts?.toDate === "function"
    ? ts.toDate().toISOString()
    : new Date(0).toISOString();
}

// Moderation happens in the client SDK (Marketing → Reviews), so approvals show within 5 minutes.
const readProductReviews = unstable_cache(
  async (productId: string): Promise<PublicReview[]> => {
    const snap = await getAdminDb()
      .collection("reviews")
      .where("productId", "==", productId)
      .limit(500)
      .get();
    return snap.docs
      .filter((d) => d.get("status") === "approved")
      .map((d) => ({
        id: d.id,
        authorName: String(d.get("authorName") ?? "Customer"),
        rating: Number(d.get("rating")) || 0,
        body: String(d.get("body") ?? ""),
        verified: d.get("verified") === true,
        createdAt: toIso(d.get("createdAt")),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  ["product-reviews"],
  { tags: [REVIEWS_TAG], revalidate: 300 }
);

/** Approved reviews for a product, newest first. Empty without Firebase Admin. */
export async function getProductReviews(
  productId: string
): Promise<PublicReview[]> {
  if (!isAdminConfigured()) return [];
  try {
    return await readProductReviews(productId);
  } catch (err) {
    console.warn("[reviews] couldn't read product reviews", err);
    return [];
  }
}

export function ratingSummary(reviews: PublicReview[]): {
  average: number;
  count: number;
} {
  const count = reviews.length;
  return {
    average: count ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0,
    count,
  };
}

export interface ReviewableItem {
  productId: string;
  title: string;
  imageSrc: string | null;
  reviewed: boolean;
}

// Approved reviews are public, so the id doesn't reveal the order; the order id is kept in the
// staff-only reviewContacts doc.
function reviewId(orderId: string, productId: string): string {
  return `v${createHash("sha256").update(`${orderId}:${productId}`).digest("hex").slice(0, 40)}`;
}

/** The order behind a signed review link, or null when the link isn't valid. */
export async function orderForReviewLink(
  orderId: unknown,
  signature: unknown
): Promise<Order | null> {
  if (
    typeof orderId !== "string" ||
    typeof signature !== "string" ||
    !isAdminConfigured()
  )
    return null;
  if (!verifyEmailLink("review", orderId, signature)) return null;
  const order = await getOrder(orderId);
  // A cancelled or refunded order isn't a purchase to vouch for.
  if (
    !order ||
    order.cancelledAt ||
    order.financialStatus === "refunded" ||
    order.financialStatus === "voided"
  )
    return null;
  return order;
}

/** One entry per product in the order, marking those already reviewed from this order. */
export async function reviewableItems(order: Order): Promise<ReviewableItem[]> {
  const seen = new Map<string, ReviewableItem>();
  for (const line of order.lineItems) {
    if (!line.productId || seen.has(line.productId)) continue;
    seen.set(line.productId, {
      productId: line.productId,
      title: line.title,
      imageSrc: line.imageSrc,
      reviewed: false,
    });
  }
  const items = [...seen.values()];
  if (items.length === 0) return items;
  const db = getAdminDb();
  const docs = await db.getAll(
    ...items.map((i) =>
      db.collection("reviews").doc(reviewId(order.id, i.productId))
    )
  );
  return items.map((item, i) => ({ ...item, reviewed: docs[i].exists }));
}

export class ReviewInputError extends Error {}

/**
 * A review from the signed link in a review request: marked as a verified buyer, one per product
 * per order, held for moderation unless Not Plugins → Review requests publishes them straight away.
 */
export async function submitVerifiedReview(input: {
  order: Order;
  productId: string;
  rating: number;
  body: string;
  name: string;
}): Promise<{ published: boolean }> {
  const { order } = input;
  if (!order.lineItems.some((l) => l.productId === input.productId))
    throw new ReviewInputError("That product isn't in this order.");
  const settings = await getReviewRequestSettings();
  const db = getAdminDb();
  const ref = db.collection("reviews").doc(reviewId(order.id, input.productId));
  const now = new Date();
  const status = settings.autoApprove ? "approved" : "pending";
  try {
    await db.runTransaction(async (tx) => {
      tx.create(ref, {
        productId: input.productId,
        authorName: input.name,
        authorEmail: null,
        rating: input.rating,
        body: input.body,
        source: "customer",
        status,
        featured: false,
        verified: true,
        createdAt: now,
        updatedAt: now,
      });
      if (order.email)
        tx.set(db.collection("reviewContacts").doc(ref.id), {
          email: order.email,
          orderId: order.id,
          createdAt: now,
        });
    });
  } catch (err) {
    if ((err as { code?: number }).code === 6)
      throw new ReviewInputError(
        "You've already reviewed this product. Thank you!"
      );
    throw err;
  }
  if (status === "approved") revalidateTag(REVIEWS_TAG);
  return { published: status === "approved" };
}
