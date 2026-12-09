"use client";

import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { useCart, type CartItem } from "@/context/cart-context";
import { useFormatMoney } from "@/context/currency-context";
import { cn } from "@/lib/utils";

export function CartLine({ item, onNavigate, size = "md" }: { item: CartItem; onNavigate?: () => void; size?: "md" | "lg" }) {
  const { updateQuantity, removeItem, breakPrice } = useCart();
  const deal = breakPrice(item);
  const unit = deal?.price ?? item.price;
  const formatMoney = useFormatMoney();
  const href = `/products/${item.handle}`;

  return (
    <li className="flex gap-4 py-5">
      <Link
        href={href}
        onClick={onNavigate}
        className={cn(
          "relative shrink-0 overflow-hidden rounded-[var(--media-radius,12px)] bg-muted",
          size === "lg" ? "aspect-[4/5] w-24 sm:w-32" : "aspect-[4/5] w-20",
        )}
        tabIndex={-1}
        aria-hidden
      >
        {item.image && <Image {...imageProps(item.image)} alt="" fill className="object-cover" sizes="128px" />}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={href} onClick={onNavigate} className="text-[0.95rem] leading-snug font-medium underline-offset-4 hover:underline">
              {item.title}
            </Link>
            {item.variantTitle && <p className="mt-0.5 text-sm text-muted-foreground">{item.variantTitle}</p>}
            <p className="mt-0.5 text-sm text-muted-foreground">
              {deal && <s className="mr-1.5">{formatMoney(item.price)}</s>}
              {formatMoney(unit)}
            </p>
            {deal && <p className="mt-0.5 text-xs font-medium">{deal.percentOff}% off for buying more</p>}
          </div>
          <p className="shrink-0 text-[0.95rem] tabular-nums">{formatMoney(unit * item.quantity)}</p>
        </div>
        <div className="mt-auto flex items-center gap-4 pt-3">
          <div className="inline-flex h-9 items-center rounded-[var(--button-radius,999px)] border border-input">
            <button
              type="button"
              onClick={() => updateQuantity(item.id, item.quantity - 1)}
              className="flex h-full w-9 items-center justify-center rounded-l-[inherit] hover:bg-muted"
              aria-label={`Decrease quantity of ${item.title}`}
            >
              <Minus className="size-3" />
            </button>
            <span className="w-8 text-center text-sm tabular-nums" aria-label="Quantity">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => updateQuantity(item.id, item.quantity + 1)}
              className="flex h-full w-9 items-center justify-center rounded-r-[inherit] hover:bg-muted"
              aria-label={`Increase quantity of ${item.title}`}
            >
              <Plus className="size-3" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.id)}
            className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
