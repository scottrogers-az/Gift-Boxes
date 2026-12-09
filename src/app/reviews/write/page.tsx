import type { Metadata } from "next";
import Link from "next/link";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import {
  orderForReviewLink,
  reviewableItems,
} from "@/features/reviews/server/reviews";
import { WriteReviews } from "@/features/reviews/components/write-reviews";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Review your order",
  robots: { index: false },
};

/** The review request email's link (signed order id): one review form per product in the order. */
export default async function WriteReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ o?: string; s?: string }>;
}) {
  await requireStorefrontPreview();
  const { o, s } = await searchParams;
  const order = await orderForReviewLink(o, s);
  const items = order ? await reviewableItems(order) : [];

  if (!order || !o || !s || items.length === 0) {
    return (
      <StorefrontLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center sm:py-24">
          <h1 className="h2">Review link not valid</h1>
          <p className="text-muted-foreground mt-4">
            This link isn&apos;t valid, or the order can no longer be reviewed.
          </p>
          <p className="mt-4">
            <Link
              href={storeHomeHref()}
              className="text-sm underline underline-offset-4"
            >
              Continue shopping
            </Link>
          </p>
        </div>
      </StorefrontLayout>
    );
  }

  const address = order.shippingAddress ?? order.billingAddress;
  const defaultName = address?.firstName
    ? `${address.firstName}${address.lastName ? ` ${address.lastName[0]}.` : ""}`
    : "";
  return (
    <StorefrontLayout>
      <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <h1 className="h2">How was your order?</h1>
        <p className="text-muted-foreground mt-2">
          Order {order.name}. Your review helps other shoppers and shows as from
          a verified buyer.
        </p>
        <div className="mt-8">
          <WriteReviews
            items={items}
            orderId={o}
            signature={s}
            defaultName={defaultName}
          />
        </div>
      </div>
    </StorefrontLayout>
  );
}
