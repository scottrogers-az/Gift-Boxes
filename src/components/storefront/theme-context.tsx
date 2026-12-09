"use client";

import { createContext, useContext } from "react";

export interface StorefrontThemeOptions {
  cardStyle: "standard" | "card";
  cardRatio: "portrait" | "square";
  cardHoverImage: boolean;
  cardSwatches: boolean;
  cardQuickAdd: boolean;
  cartType: "drawer" | "page";
}

const DEFAULT_THEME_OPTIONS: StorefrontThemeOptions = {
  cardStyle: "standard",
  cardRatio: "portrait",
  cardHoverImage: true,
  cardSwatches: true,
  cardQuickAdd: true,
  cartType: "drawer",
};

const ThemeOptionsContext = createContext<StorefrontThemeOptions>(DEFAULT_THEME_OPTIONS);

export function ThemeOptionsProvider({
  value,
  children,
}: {
  value: StorefrontThemeOptions;
  children: React.ReactNode;
}) {
  return <ThemeOptionsContext.Provider value={value}>{children}</ThemeOptionsContext.Provider>;
}

export function useThemeOptions(): StorefrontThemeOptions {
  return useContext(ThemeOptionsContext);
}

const StoreNameContext = createContext("Store");

/** Store name from Settings → General, provided once by the root layout. */
export function StoreNameProvider({ name, children }: { name: string; children: React.ReactNode }) {
  return <StoreNameContext.Provider value={name}>{children}</StoreNameContext.Provider>;
}

export function useStoreName(): string {
  return useContext(StoreNameContext);
}
