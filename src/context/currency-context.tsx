"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { formatMoney, type MinorUnits } from "@/lib/money";

const CurrencyContext = createContext("USD");

/** Store currency from Settings → General, provided once by the root layout. */
export function CurrencyProvider({ currencyCode, children }: { currencyCode: string; children: ReactNode }) {
  return <CurrencyContext.Provider value={currencyCode}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): string {
  return useContext(CurrencyContext);
}

export function useFormatMoney(): (minor: MinorUnits) => string {
  const currencyCode = useCurrency();
  return useCallback((minor: MinorUnits) => formatMoney(minor, currencyCode), [currencyCode]);
}
