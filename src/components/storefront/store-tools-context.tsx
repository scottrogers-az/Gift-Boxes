"use client";

import { createContext, useContext, useMemo } from "react";
import type { CardBadgeSettings } from "@/features/not-plugins/product-badges";
import type { FreeShippingBarSettings } from "@/features/not-plugins/free-shipping-bar";

/** Not Plugins settings the storefront's shared UI (product cards, cart) reads; loaded once by the root layout. */
export interface StoreTools {
  badges: CardBadgeSettings | null;
  bestsellerIds: string[];
  freeShippingBar: FreeShippingBarSettings | null;
}

const StoreToolsContext = createContext<
  StoreTools & { bestsellers: Set<string> }
>({
  badges: null,
  bestsellerIds: [],
  bestsellers: new Set(),
  freeShippingBar: null,
});

export function StoreToolsProvider({
  value,
  children,
}: {
  value: StoreTools;
  children: React.ReactNode;
}) {
  const context = useMemo(
    () => ({ ...value, bestsellers: new Set(value.bestsellerIds) }),
    [value]
  );
  return (
    <StoreToolsContext.Provider value={context}>
      {children}
    </StoreToolsContext.Provider>
  );
}

export function useStoreTools() {
  return useContext(StoreToolsContext);
}
