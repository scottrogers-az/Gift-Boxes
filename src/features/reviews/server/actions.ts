"use server";

import { clientIp, rateLimit } from "@/lib/rate-limit";
import type { ActionResult } from "@/features/settings/action-result";
import {
  ReviewInputError,
  orderForReviewLink,
  submitVerifiedReview,
} from "@/features/reviews/server/reviews";

const HOUR = 60 * 60 * 1000;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Public: a review from the signed link in a review request email. */
export async function submitVerifiedReviewAction(input: {
  orderId: unknown;
  signature: unknown;
  productId: unknown;
  rating: unknown;
  body: unknown;
  name: unknown;
}): Promise<ActionResult<{ published: boolean }>> {
  const order = await orderForReviewLink(input?.orderId, input?.signature);
  if (!order) return { ok: false, error: "This review link isn't valid." };
  const rating = Number(input.rating);
  const body = text(input.body, 2000);
  const name = text(input.name, 80);
  const productId = text(input.productId, 128);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return { ok: false, error: "Choose a rating." };
  if (!body)
    return { ok: false, error: "Write a few words about the product." };
  if (!name)
    return { ok: false, error: "Add the name to show with your review." };
  if (!(await rateLimit(`review:${await clientIp()}`, 20, HOUR))) {
    return { ok: false, error: "Too many reviews from here. Try again later." };
  }
  try {
    return {
      ok: true,
      ...(await submitVerifiedReview({ order, productId, rating, body, name })),
    };
  } catch (err) {
    if (err instanceof ReviewInputError)
      return { ok: false, error: err.message };
    console.error("[reviews] couldn't save a review", err);
    return { ok: false, error: "Couldn't save your review. Try again." };
  }
}
