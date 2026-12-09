"use client";

import { useEffect } from "react";
import { useCart } from "@/context/cart-context";

/** Empties the cart once an order is confirmed. */
export function ClearCart() {
  const { clearCart } = useCart();
  useEffect(() => {
    clearCart();
  }, [clearCart]);
  return null;
}
