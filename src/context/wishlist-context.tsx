"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/hooks/use-auth";
import { getUserDoc, updateUserDoc } from "@/lib/firestore/users";

const STORAGE_KEY = "wishlist_product_ids";

interface WishlistContextValue {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  count: number;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

function readLocal(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeLocal(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {}
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Initial load: localStorage first, then merge with Firestore if signed in
  useEffect(() => {
    const local = readLocal();
    setIds(local);
    setHydrated(true);

    if (!user) return;

    getUserDoc(user.uid)
      .then((doc) => {
        const remote = (doc as unknown as { wishlist?: string[] } | null)?.wishlist ?? [];
        const merged = Array.from(new Set([...local, ...remote]));
        setIds(merged);
        writeLocal(merged);
        if (merged.length !== remote.length) {
          updateUserDoc(user.uid, {
            wishlist: merged,
          } as unknown as Parameters<typeof updateUserDoc>[1]).catch(() => {});
        }
      })
      .catch(() => {});
  }, [user]);

  const persist = useCallback(
    (next: string[]) => {
      writeLocal(next);
      if (user) {
        updateUserDoc(user.uid, {
          wishlist: next,
        } as unknown as Parameters<typeof updateUserDoc>[1]).catch(() => {});
      }
    },
    [user],
  );

  const toggle = useCallback(
    (id: string) => {
      setIds((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  return (
    <WishlistContext.Provider
      value={{
        ids: hydrated ? ids : [],
        has,
        toggle,
        count: ids.length,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used within WishlistProvider");
  return ctx;
}
