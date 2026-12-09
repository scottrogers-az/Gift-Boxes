"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/cart-context";
import { NativeSelect } from "@/features/settings/components/form-kit";
import { useMarketingOptIn } from "@/features/checkout/components/marketing-opt-in";
import type { StartCheckoutResult } from "@/features/checkout/types";
import {
  paypalAvailableAction,
  paypalShippingAction,
  startPaypalCheckoutAction,
} from "@/features/paypal/server/checkout-actions";

type CheckoutError = Extract<StartCheckoutResult, { ok: false }>;

// One check per page load, shared by the cart drawer and the cart page.
let availability: Promise<boolean> | null = null;
function usePaypalAvailable(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    availability ??= paypalAvailableAction().catch(() => false);
    let live = true;
    availability.then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}

const FAILED: CheckoutError = { ok: false, code: "failed", error: "We couldn't start PayPal checkout. Please try again." };

export function PaypalCheckout({ disabled, onError }: { disabled: boolean; onError: (e: CheckoutError | null) => void }) {
  const available = usePaypalAvailable();
  const { items, discountCode } = useCart();
  const { accepted: acceptsMarketing } = useMarketingOptIn();
  const [open, setOpen] = useState(false);
  const [countries, setCountries] = useState<{ code: string; name: string }[]>([]);
  const [country, setCountry] = useState("");
  const [options, setOptions] = useState<{ rateId: string; title: string; price: string }[]>([]);
  const [rateId, setRateId] = useState("");
  const [loading, setLoading] = useState<"shipping" | "redirect" | null>(null);
  const lines = items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity }));
  const cartKey = JSON.stringify(lines) + (discountCode ?? "");

  // Prices and rates depend on the cart, so a changed cart starts the choice again.
  useEffect(() => {
    setOpen(false);
    setCountry("");
    setOptions([]);
    setRateId("");
  }, [cartKey]);

  if (!available) return null;

  async function go(shipping: { countryCode: string; rateId: string } | null) {
    setLoading("redirect");
    onError(null);
    try {
      const res = await startPaypalCheckoutAction(lines, discountCode ?? undefined, acceptsMarketing, shipping);
      if (res.ok) return window.location.assign(res.url);
      onError(res);
    } catch {
      onError(FAILED);
    }
    setLoading(null);
  }

  async function start() {
    setLoading("shipping");
    onError(null);
    try {
      const res = await paypalShippingAction(lines, discountCode ?? undefined);
      if (!res.ok) {
        setLoading(null);
        return onError(res);
      }
      if (!res.needsShipping) return go(null);
      setCountries(res.countries);
      setOpen(true);
    } catch {
      onError(FAILED);
    }
    setLoading(null);
  }

  async function pickCountry(code: string) {
    setCountry(code);
    setOptions([]);
    setRateId("");
    if (!code) return;
    setLoading("shipping");
    try {
      const res = await paypalShippingAction(lines, discountCode ?? undefined, code);
      if (!res.ok) onError(res);
      else if (res.needsShipping) {
        setOptions(res.options);
        setRateId(res.options[0]?.rateId ?? "");
      }
    } catch {
      onError(FAILED);
    }
    setLoading(null);
  }

  const busy = disabled || loading !== null;

  return (
    <div className="space-y-2">
      {!open && (
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#ffc439] text-sm font-semibold text-[#003087] transition hover:brightness-95 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Pay with PayPal
        </button>
      )}
      {open && (
        <div className="space-y-2 rounded-md border p-3 text-sm">
          <p className="font-medium">Where should we ship?</p>
          <NativeSelect
            aria-label="Shipping country"
            value={country}
            onChange={(e) => pickCountry(e.target.value)}
            disabled={busy}
            options={[{ value: "", label: "Choose a country" }, ...countries.map((c) => ({ value: c.code, label: c.name }))]}
          />
          {country && loading !== "shipping" && options.length === 0 && (
            <p className="text-xs text-destructive">There&apos;s no shipping to this country for this cart.</p>
          )}
          {options.length > 0 && (
            <div className="space-y-1">
              {options.map((o) => (
                <label key={o.rateId} className="flex cursor-pointer items-center justify-between gap-2 rounded px-1 py-0.5">
                  <span className="flex items-center gap-2">
                    <input type="radio" name="paypal-rate" checked={rateId === o.rateId} onChange={() => setRateId(o.rateId)} />
                    {o.title}
                  </span>
                  <span className="text-muted-foreground">{o.price}</span>
                </label>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Use an address in this country on PayPal.</p>
          <div className="flex gap-2">
            <Button
              className="flex-1 bg-[#ffc439] text-[#003087] hover:bg-[#ffc439]/90"
              disabled={busy || !country || !rateId}
              onClick={() => go({ countryCode: country, rateId })}
            >
              {loading === "redirect" && <Loader2 className="h-4 w-4 animate-spin" />}
              Continue to PayPal
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={loading === "redirect"}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
