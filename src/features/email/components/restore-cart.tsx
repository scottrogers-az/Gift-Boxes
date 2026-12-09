"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCart, type CartItemInput } from "@/context/cart-context";

/** Replaces the cart with the abandoned checkout's items, then opens the cart page. */
export function RestoreCart({ lines }: { lines: (CartItemInput & { quantity: number })[] }) {
  const { replaceCart } = useCart();
  const router = useRouter();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    replaceCart(lines);
    router.replace("/cart");
  }, [lines, replaceCart, router]);

  return <p className="py-24 text-center text-sm text-muted-foreground">Restoring your cart…</p>;
}
