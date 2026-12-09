"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Star } from "lucide-react";
import { imageProps } from "@/lib/images";
import { cn } from "@/lib/utils";
import type { ReviewableItem } from "@/features/reviews/server/reviews";
import { submitVerifiedReviewAction } from "@/features/reviews/server/actions";

function ReviewItem({
  item,
  orderId,
  signature,
  defaultName,
}: {
  item: ReviewableItem;
  orderId: string;
  signature: string;
  defaultName: string;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState("");
  const [name, setName] = useState(defaultName);
  const [done, setDone] = useState<null | "published" | "pending">(
    item.reviewed ? "published" : null
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await submitVerifiedReviewAction({
        orderId,
        signature,
        productId: item.productId,
        rating,
        body,
        name,
      });
      if (res.ok) setDone(res.published ? "published" : "pending");
      else setError(res.error);
    });
  }

  return (
    <div className="border-border rounded-xl border p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="bg-muted relative size-14 shrink-0 overflow-hidden rounded-md">
          {item.imageSrc && (
            <Image
              {...imageProps(item.imageSrc)}
              alt={item.title}
              fill
              sizes="56px"
              className="object-cover"
            />
          )}
        </div>
        <p className="font-medium">{item.title}</p>
      </div>
      {done ? (
        <p className="text-muted-foreground mt-4 text-sm">
          {item.reviewed
            ? "You've reviewed this product. Thank you!"
            : done === "published"
              ? "Thanks! Your review is live."
              : "Thanks! Your review will appear once it's been checked."}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                className="p-0.5"
              >
                <Star
                  className={cn(
                    "size-7",
                    (hover || rating) >= n
                      ? "text-foreground fill-current"
                      : "text-muted-foreground/40"
                  )}
                />
              </button>
            ))}
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={4}
            placeholder="What did you like or dislike?"
            className="border-border bg-background w-full rounded-md border px-3 py-2 text-sm"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="Name shown with your review"
            className="border-border bg-background h-10 w-full rounded-md border px-3 text-sm"
          />
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-primary h-10 px-5"
            disabled={pending || rating === 0}
          >
            {pending ? "Sending…" : "Submit review"}
          </button>
        </form>
      )}
    </div>
  );
}

export function WriteReviews({
  items,
  orderId,
  signature,
  defaultName,
}: {
  items: ReviewableItem[];
  orderId: string;
  signature: string;
  defaultName: string;
}) {
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <ReviewItem
          key={item.productId}
          item={item}
          orderId={orderId}
          signature={signature}
          defaultName={defaultName}
        />
      ))}
    </div>
  );
}
