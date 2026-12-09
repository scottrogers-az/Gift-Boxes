"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { MinorUnits } from "@/lib/money";
import type { Product } from "@/features/products/types";
import { variantImage } from "@/features/products/variants";
import { fetchStorefrontProducts } from "@/features/products/server/storefront-actions";
import {
  quantityBreakPricesAction,
  type BreakPrice,
} from "@/features/not-plugins/server/storefront-actions";

/**
 * A cart line references a product variant. The title/price/image fields are a display
 * snapshot only; checkout re-reads variant prices on the server.
 */
export interface CartItem {
  /** `${productId}::${variantId}` */
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  handle: string;
  title: string;
  variantTitle: string | null;
  price: MinorUnits;
  image: string | null;
}

export type CartItemInput = Omit<CartItem, "id" | "quantity">;

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: CartItemInput, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  /** Empties the cart and forgets the discount code (after a completed order). */
  clearCart: () => void;
  /** Replaces the cart (an abandoned checkout's recovery link). The discount code is kept. */
  replaceCart: (items: (CartItemInput & { quantity: number })[]) => void;
  /** Code applied from a `/discount/CODE` link; validated on the server at checkout. */
  discountCode: string | null;
  setDiscountCode: (code: string | null) => void;
  totalItems: number;
  /** Minor units, after quantity breaks. */
  totalPrice: MinorUnits;
  /** A line's quantity break price (Not Plugins → Quantity breaks), when one applies. */
  breakPrice: (item: CartItem) => BreakPrice | null;
}

const STORAGE_KEY = "cart_v2";
const DISCOUNT_KEY = "cart_discount";
const MAX_LINE_QUANTITY = 999;
const MAX_RECONCILE = 50;

const CartContext = createContext<CartContextValue | null>(null);

function isCartItem(value: unknown): value is CartItem {
  const v = value as CartItem;
  return (
    typeof v?.id === "string" &&
    typeof v.productId === "string" &&
    typeof v.variantId === "string" &&
    typeof v.title === "string" &&
    Number.isInteger(v.price) &&
    Number.isInteger(v.quantity) &&
    v.quantity > 0
  );
}

function loadCart(): CartItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isCartItem) : [];
  } catch {
    return [];
  }
}

/**
 * Drops lines whose product or variant is gone (deleted, archived, drafted) and refreshes
 * the display snapshot. Only lines for products in `checked` are touched, so items added
 * while the lookup was in flight survive.
 */
function reconcile(
  items: CartItem[],
  checked: Set<string>,
  products: Product[]
): CartItem[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return items.flatMap((item) => {
    if (!checked.has(item.productId)) return [item];
    const product = byId.get(item.productId);
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant) return [];
    return [
      {
        ...item,
        handle: product.handle,
        title: product.title,
        variantTitle: variant.optionValues.length ? variant.title : null,
        price: variant.price,
        image: variantImage(product, variant)?.src ?? null,
      },
    ];
  });
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [discountCode, setDiscountCodeState] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const stored = loadCart();
    setItems(stored);
    try {
      setDiscountCodeState(window.localStorage.getItem(DISCOUNT_KEY) || null);
    } catch {}
    loaded.current = true;
    const checked = new Set(
      stored.map((i) => i.productId).slice(0, MAX_RECONCILE)
    );
    if (checked.size === 0) return;
    fetchStorefrontProducts([...checked])
      .then((products) => {
        // An empty result is more likely a failed catalogue read than a fully stale cart.
        if (products.length > 0)
          setItems((prev) => reconcile(prev, checked, products));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback((item: CartItemInput, quantity = 1) => {
    const id = `${item.productId}::${item.variantId}`;
    const add = Math.max(1, Math.round(quantity));
    setItems((prev) => {
      const existing = prev.find((i) => i.id === id);
      if (existing) {
        return prev.map((i) =>
          i.id === id
            ? {
                ...i,
                ...item,
                quantity: Math.min(MAX_LINE_QUANTITY, i.quantity + add),
              }
            : i
        );
      }
      return [
        ...prev,
        { ...item, id, quantity: Math.min(MAX_LINE_QUANTITY, add) },
      ];
    });
    setIsOpen(true);
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    setItems((prev) =>
      quantity <= 0
        ? prev.filter((i) => i.id !== id)
        : prev.map((i) =>
            i.id === id
              ? { ...i, quantity: Math.min(MAX_LINE_QUANTITY, quantity) }
              : i
          )
    );
  }, []);

  const setDiscountCode = useCallback((code: string | null) => {
    const clean = code?.trim().slice(0, 50) || null;
    setDiscountCodeState(clean);
    try {
      if (clean) window.localStorage.setItem(DISCOUNT_KEY, clean);
      else window.localStorage.removeItem(DISCOUNT_KEY);
    } catch {}
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setDiscountCode(null);
    // Child effects run before this provider's load effect, so clear storage now or the
    // stored cart is reloaded right after (e.g. on the thank-you page after Stripe's redirect).
    try {
      window.localStorage.setItem(STORAGE_KEY, "[]");
    } catch {}
  }, [setDiscountCode]);

  const replaceCart = useCallback(
    (input: (CartItemInput & { quantity: number })[]) => {
      const next: CartItem[] = input.map(({ quantity, ...item }) => ({
        ...item,
        id: `${item.productId}::${item.variantId}`,
        quantity: Math.min(
          MAX_LINE_QUANTITY,
          Math.max(1, Math.round(quantity))
        ),
      }));
      setItems(next);
      // As in clearCart: written now so the load effect (which runs after child effects) reads it and reconciles prices.
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
    },
    []
  );

  // Quantity break prices come from the server (same rules as checkout) and only count for the
  // exact lines and quantities they were computed for, so a stale or failed answer shows none.
  const [breakPrices, setBreakPrices] = useState<{
    key: string;
    prices: Record<string, BreakPrice>;
  }>({ key: "", prices: {} });
  const linesKey = items.map((i) => `${i.id}x${i.quantity}`).join(",");
  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    const key = linesKey;
    const timer = setTimeout(() => {
      quantityBreakPricesAction(
        items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        }))
      )
        .then((res) => {
          if (!cancelled)
            setBreakPrices({ key, prices: res.enabled ? res.prices : {} });
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- linesKey captures ids and quantities
  }, [linesKey]);

  const breakPrice = useCallback(
    (item: CartItem): BreakPrice | null => {
      if (breakPrices.key !== linesKey) return null;
      const b = breakPrices.prices[item.id];
      // Ignore a stale answer from before the line's price was refreshed.
      return b && b.compareAtPrice === item.price ? b : null;
    },
    [breakPrices, linesKey]
  );

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce(
    (sum, i) => sum + (breakPrice(i)?.price ?? i.price) * i.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        openCart,
        closeCart,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        replaceCart,
        discountCode,
        setDiscountCode,
        totalItems,
        totalPrice,
        breakPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
