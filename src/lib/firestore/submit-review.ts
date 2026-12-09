"use server";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Public: reviews land as pending; the email goes to `reviewContacts`, which only staff can read. */
export async function submitReviewAction(input: {
  name: unknown;
  email: unknown;
  rating: unknown;
  body: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAdminConfigured()) return { ok: false, error: "Reviews aren't available yet." };
  const name = text(input?.name, 80);
  const body = text(input?.body, 2000);
  const email = text(input?.email, 254);
  const rating = Number(input?.rating);
  if (!name || !body) return { ok: false, error: "Add your name and a review." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Choose a rating." };
  if (email && !EMAIL_PATTERN.test(email)) return { ok: false, error: "Enter a valid email address." };

  const db = getAdminDb();
  const ref = db.collection("reviews").doc();
  const now = new Date();
  const batch = db.batch();
  batch.set(ref, {
    productId: null,
    authorName: name,
    authorEmail: null,
    rating,
    body,
    source: "customer",
    status: "pending",
    featured: false,
    createdAt: now,
    updatedAt: now,
  });
  if (email) batch.set(db.collection("reviewContacts").doc(ref.id), { email, createdAt: now });
  await batch.commit();
  return { ok: true };
}
