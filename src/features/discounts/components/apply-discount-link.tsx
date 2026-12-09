"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/cart-context";

/** Shopify-style shareable link: `/discount/CODE?redirect=/products/x` stores the code for checkout. */
export function ApplyDiscountLink({ code, redirectTo }: { code: string | null; redirectTo: string }) {
  const { setDiscountCode } = useCart();
  const router = useRouter();
  useEffect(() => {
    if (code) setDiscountCode(code);
    router.replace(redirectTo);
  }, [code, redirectTo, setDiscountCode, router]);
  return null;
}
