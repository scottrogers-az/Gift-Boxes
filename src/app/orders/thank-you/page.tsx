import type { Metadata } from "next";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { resolvePaypalThankYou, resolveThankYou } from "@/features/orders/server/thank-you";
import { getSessionUser } from "@/features/staff/server/access";
import { getCheckoutSettings } from "@/features/settings/server/loaders";
import { OrderStatus } from "@/features/orders/components/order-status";
import { ClearCart } from "@/features/orders/components/clear-cart";
import { RefreshSoon } from "@/features/orders/components/refresh-soon";

export const metadata: Metadata = { title: "Thank you" };

export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; gateway?: string; token?: string }>;
}) {
  await requireStorefrontPreview({ passwordGate: false });
  const params = await searchParams;
  const result = params.gateway === "paypal" ? await resolvePaypalThankYou(params.token) : await resolveThankYou(params.session_id);

  if (result.state === "order") {
    const [user, checkout] = await Promise.all([getSessionUser(), getCheckoutSettings()]);
    return (
      <>
        <ClearCart />
        <OrderStatus
          order={result.order}
          thankYou
          accountPrompt={!user && !result.order.uid && checkout.customerAccounts !== "disabled"}
        />
        <div className="mt-10 flex justify-end">
          <Button render={<Link href={storeHomeHref()} />} nativeButton={false}>
            Continue shopping
          </Button>
        </div>
      </>
    );
  }

  if (result.state === "processing") {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <ClearCart />
        <RefreshSoon />
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <h1 className="text-2xl font-semibold tracking-tight">Confirming your order…</h1>
        <p className="text-sm text-muted-foreground">
          Your payment went through. This page updates as soon as your order is ready.
        </p>
      </div>
    );
  }

  if (result.state === "failed") {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Your order wasn&apos;t placed</h1>
        <p className="max-w-md text-sm text-muted-foreground">{result.message}</p>
        <Button render={<Link href="/cart" />} nativeButton={false} variant="outline">
          Back to cart
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">We couldn&apos;t find that order</h1>
      <p className="text-sm text-muted-foreground">
        If you completed a payment, check your email for the order confirmation.
      </p>
      <Button render={<Link href="/cart" />} nativeButton={false} variant="outline">
        Back to cart
      </Button>
    </div>
  );
}
