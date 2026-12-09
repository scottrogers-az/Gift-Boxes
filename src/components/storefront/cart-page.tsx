"use client";

import Link from "next/link";
import { useCart } from "@/context/cart-context";
import { useFormatMoney } from "@/context/currency-context";
import { CheckoutButton } from "@/features/checkout/components/checkout-button";
import { FreeShippingBar } from "@/components/cart/free-shipping-bar";
import { CartLine } from "./cart-line";

export function CartPage({ heading, note }: { heading: string; note: string }) {
  const { items, totalItems, totalPrice } = useCart();
  const formatMoney = useFormatMoney();

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <h1 className="h1">{heading}</h1>
        <p className="mt-4 text-muted-foreground">Your cart is empty.</p>
        <Link href="/collections/all" className="btn btn-primary mt-8 h-12 px-7">
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="h1">{heading}</h1>
        <Link href="/collections/all" className="text-sm underline underline-offset-4">
          Continue shopping
        </Link>
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <section aria-label="Cart items">
          <div className="hidden border-b border-border pb-3 text-xs tracking-[0.14em] text-muted-foreground uppercase sm:flex sm:justify-between">
            <span>Product</span>
            <span>Total</span>
          </div>
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <CartLine key={item.id} item={item} size="lg" />
            ))}
          </ul>
        </section>
        <aside className="h-fit space-y-4 rounded-[var(--card-radius)] bg-muted p-6 lg:sticky lg:top-28">
          <FreeShippingBar />
          <div className="flex items-baseline justify-between">
            <span>
              Subtotal <span className="text-sm text-muted-foreground">({totalItems})</span>
            </span>
            <span className="text-xl tabular-nums">{formatMoney(totalPrice)}</span>
          </div>
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
          <CheckoutButton className="h-12 w-full rounded-[var(--button-radius)] text-sm" />
        </aside>
      </div>
    </div>
  );
}
