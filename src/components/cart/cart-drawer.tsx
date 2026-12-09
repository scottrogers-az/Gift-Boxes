"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useFormatMoney } from "@/context/currency-context";
import { CheckoutButton } from "@/features/checkout/components/checkout-button";
import { CartLine } from "@/components/storefront/cart-line";
import { FreeShippingBar } from "./free-shipping-bar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function CartDrawer() {
  const { items, isOpen, closeCart, totalItems, totalPrice } = useCart();
  const formatMoney = useFormatMoney();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-border border-b px-6 py-5">
          <SheetTitle className="font-heading flex items-baseline gap-2 text-2xl font-normal">
            Cart
            <span className="text-muted-foreground font-sans text-sm">
              {totalItems} {totalItems === 1 ? "item" : "items"}
            </span>
          </SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
            <span className="bg-muted flex size-16 items-center justify-center rounded-full">
              <ShoppingBag
                className="text-muted-foreground size-6"
                strokeWidth={1.5}
              />
            </span>
            <p className="font-heading text-2xl">Your cart is empty</p>
            <Link
              href="/collections/all"
              onClick={closeCart}
              className="btn btn-primary h-11 px-6"
            >
              Continue shopping
            </Link>
          </div>
        ) : (
          <>
            <FreeShippingBar className="border-border border-b px-6 py-4" />
            <ul className="divide-border flex-1 divide-y overflow-y-auto px-6">
              {items.map((item) => (
                <CartLine key={item.id} item={item} onNavigate={closeCart} />
              ))}
            </ul>
            <div className="border-border space-y-4 border-t px-6 py-6">
              <div className="flex items-baseline justify-between">
                <span className="text-sm">Subtotal</span>
                <span className="text-lg tabular-nums">
                  {formatMoney(totalPrice)}
                </span>
              </div>
              <p className="text-muted-foreground text-xs">
                Taxes, discounts and shipping calculated at checkout.
              </p>
              <CheckoutButton className="h-12 w-full rounded-[var(--button-radius)] text-sm" />
              <Link
                href="/cart"
                onClick={closeCart}
                className="text-muted-foreground hover:text-foreground block text-center text-sm underline underline-offset-4"
              >
                View cart
              </Link>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
