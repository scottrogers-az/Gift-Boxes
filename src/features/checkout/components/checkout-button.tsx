"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/cart-context";
import { isSellerDeployment } from "@/config/landing";
import { startCheckoutAction } from "@/features/checkout/server/actions";
import { DEMO_CHECKOUT_MESSAGE, type StartCheckoutResult } from "@/features/checkout/types";
import { MarketingOptInCheckbox, useMarketingOptIn } from "@/features/checkout/components/marketing-opt-in";
import { PaypalCheckout } from "@/features/paypal/components/paypal-checkout";
import { cn } from "@/lib/utils";

type CheckoutError = Extract<StartCheckoutResult, { ok: false }>;

export function CheckoutButton({ className }: { className?: string }) {
  const { items, discountCode, setDiscountCode } = useCart();
  const { accepted: acceptsMarketing } = useMarketingOptIn();
  const [error, setError] = useState<CheckoutError | null>(null);
  const [pending, startTransition] = useTransition();
  const [redirecting, setRedirecting] = useState(false);
  const busy = pending || redirecting;
  const demo = isSellerDeployment();

  function checkout() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await startCheckoutAction(
          items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          discountCode ?? undefined,
          acceptsMarketing,
        );
        if (result.ok) {
          setRedirecting(true);
          window.location.assign(result.url);
        } else {
          setError(result);
        }
      } catch {
        setError({ ok: false, code: "failed", error: "We couldn't start checkout. Please try again." });
      }
    });
  }

  return (
    <div className="w-full space-y-3">
      {discountCode && (
        <div className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Tag className="h-3.5 w-3.5" />
            Discount <span className="font-medium text-foreground">{discountCode}</span> applies at checkout
          </span>
          <button
            type="button"
            onClick={() => {
              setDiscountCode(null);
              setError(null);
            }}
            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Remove discount code"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!demo && <MarketingOptInCheckbox />}

      <Button
        className={cn("w-full", className)}
        size="lg"
        disabled={demo || items.length === 0 || busy}
        onClick={checkout}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {busy ? "Going to checkout…" : "Check out"}
      </Button>

      {!demo && items.length > 0 && <PaypalCheckout disabled={busy} onError={setError} />}

      {demo && <p className="text-center text-xs text-muted-foreground">{DEMO_CHECKOUT_MESSAGE}</p>}

      {error && (
        <div role="alert" className="space-y-1 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error.lineErrors && error.lineErrors.length > 1 ? (
            <ul className="list-disc space-y-0.5 pl-4">
              {error.lineErrors.map((l) => (
                <li key={`${l.productId}::${l.variantId}`}>{l.message}</li>
              ))}
            </ul>
          ) : (
            <p>{error.error}</p>
          )}
          {error.code === "sign_in_required" && (
            <Link href="/login?redirect=/cart" className="font-medium underline underline-offset-4">
              Sign in
            </Link>
          )}
          {error.code === "discount" && (
            <button
              type="button"
              onClick={() => {
                setDiscountCode(null);
                setError(null);
              }}
              className="font-medium underline underline-offset-4"
            >
              Check out without the code
            </button>
          )}
        </div>
      )}
    </div>
  );
}
