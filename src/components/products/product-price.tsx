"use client";

import type { MinorUnits } from "@/lib/money";
import { useFormatMoney } from "@/context/currency-context";
import { cn } from "@/lib/utils";

export function ProductPrice({
  price,
  compareAtPrice,
  from = false,
  className,
}: {
  price: MinorUnits;
  compareAtPrice?: MinorUnits | null;
  from?: boolean;
  className?: string;
}) {
  const formatMoney = useFormatMoney();
  const onSale = compareAtPrice != null && compareAtPrice > price;
  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      <span>
        {from && <span className="mr-1 text-sm font-normal text-muted-foreground">From</span>}
        {formatMoney(price)}
      </span>
      {onSale && (
        <s className="text-sm font-normal text-muted-foreground">
          {formatMoney(compareAtPrice)}
        </s>
      )}
    </span>
  );
}
