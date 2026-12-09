"use client";

import { useEffect, useState } from "react";
import { getFeaturedReviews } from "@/lib/firestore/reviews";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { StarRating } from "@/components/products/star-rating";

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  detail: string;
  rating: number;
}

export function TestimonialsList({
  fallback,
  useReviews,
  max,
}: {
  fallback: Testimonial[];
  useReviews: boolean;
  max: number;
}) {
  const [items, setItems] = useState<Testimonial[]>(fallback);

  useEffect(() => {
    setItems(fallback);
    if (!useReviews || !isFirebaseConfigured()) return;
    let cancelled = false;
    getFeaturedReviews(max)
      .then((reviews) => {
        if (cancelled || reviews.length === 0) return;
        setItems(
          reviews.map((r) => ({
            id: r.id,
            quote: r.body,
            author: r.authorName,
            detail: r.source === "google" ? "Google review" : "Verified buyer",
            rating: r.rating,
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fallback, useReviews, max]);

  return (
    <ul className="grid gap-4 md:grid-cols-3 md:gap-6">
      {items.slice(0, max).map((t) => (
        <li key={t.id} className="flex flex-col rounded-[var(--card-radius)] border border-border p-7 md:p-8">
          <span aria-hidden className="font-heading text-6xl leading-none text-[var(--scheme-accent)]">
            &ldquo;
          </span>
          <blockquote className="mt-2 flex-1 font-heading text-[1.3rem] leading-snug">{t.quote}</blockquote>
          <div className="mt-8 flex items-end justify-between gap-4 border-t border-border pt-5">
            <div>
              <p className="text-sm font-medium">{t.author}</p>
              {t.detail && <p className="text-xs text-muted-foreground">{t.detail}</p>}
            </div>
            {t.rating > 0 && <StarRating rating={t.rating} showCount={false} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
