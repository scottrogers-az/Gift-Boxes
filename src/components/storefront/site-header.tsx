"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LayoutDashboard, Menu, Search, ShoppingBag, User } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/context/cart-context";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PredictiveSearch } from "./predictive-search";
import { useThemeOptions } from "./theme-context";
import { cn } from "@/lib/utils";

export interface HeaderLink {
  title: string;
  href: string;
  items: HeaderLink[];
}

interface SiteHeaderProps {
  storeName: string;
  homeHref: string;
  logo: string;
  menu: HeaderLink[];
  layout: "logo-left" | "logo-center";
  sticky: boolean;
  showSearch: boolean;
  schemeClass: string;
}

export function SiteHeader({ storeName, homeHref, logo, menu, layout, sticky, showSearch, schemeClass }: SiteHeaderProps) {
  const { user, loading, isStaff } = useAuth();
  const { totalItems, openCart, isOpen, closeCart } = useCart();
  const { cartType } = useThemeOptions();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // With the page cart, "added to cart" goes to /cart instead of opening the drawer.
  useEffect(() => {
    if (cartType !== "page" || !isOpen) return;
    closeCart();
    if (pathname !== "/cart") router.push("/cart");
  }, [cartType, isOpen, closeCart, pathname, router]);

  const brand = (
    <Link href={homeHref} className="flex shrink-0 items-center" aria-label={`${storeName} home`}>
      {logo ? (
        <Image
          {...imageProps(logo)}
          alt={storeName}
          width={260}
          height={80}
          priority
          className="h-auto max-h-14 w-[var(--logo-width)] object-contain"
        />
      ) : (
        <span className="font-heading text-[1.6rem] leading-none tracking-tight">{storeName}</span>
      )}
    </Link>
  );

  const nav = (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-1">
        {menu.map((item) => (
          <li key={item.title} className="group/nav relative">
            <Link
              href={item.href}
              className="flex items-center gap-1 rounded-full px-3 py-2 text-[0.92rem] transition-colors hover:bg-muted"
              aria-haspopup={item.items.length > 0 || undefined}
            >
              {item.title}
              {item.items.length > 0 && <ChevronDown className="size-3.5 transition-transform group-hover/nav:rotate-180" />}
            </Link>
            {item.items.length > 0 && (
              <div className="invisible absolute top-full left-0 z-50 pt-2 opacity-0 transition-all duration-200 group-focus-within/nav:visible group-focus-within/nav:opacity-100 group-hover/nav:visible group-hover/nav:opacity-100">
                <ul className="min-w-56 rounded-2xl border border-border bg-background p-2 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.25)]">
                  {item.items.map((child) => (
                    <li key={child.title}>
                      <Link href={child.href} className="block rounded-xl px-4 py-2.5 text-sm transition-colors hover:bg-muted">
                        {child.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );

  const iconButton = "relative flex size-10 items-center justify-center rounded-full transition-colors hover:bg-muted";

  const actions = (
    <div className="flex items-center justify-end gap-0.5">
      {showSearch && (
        <button type="button" className={iconButton} aria-label="Search" onClick={() => setSearchOpen(true)}>
          <Search className="size-5" strokeWidth={1.6} />
        </button>
      )}
      {!loading && isStaff && (
        <Link href="/admin" className={cn(iconButton, "hidden sm:flex")} aria-label="Admin">
          <LayoutDashboard className="size-5" strokeWidth={1.6} />
        </Link>
      )}
      <Link href={user ? "/account" : "/login"} className={cn(iconButton, "hidden sm:flex")} aria-label={user ? "Account" : "Log in"}>
        <User className="size-5" strokeWidth={1.6} />
      </Link>
      {cartType === "page" ? (
        <Link href="/cart" className={iconButton} aria-label={`Cart, ${totalItems} items`}>
          <ShoppingBag className="size-5" strokeWidth={1.6} />
          <CartCount count={totalItems} />
        </Link>
      ) : (
        <button type="button" className={iconButton} aria-label={`Cart, ${totalItems} items`} onClick={openCart}>
          <ShoppingBag className="size-5" strokeWidth={1.6} />
          <CartCount count={totalItems} />
        </button>
      )}
    </div>
  );

  return (
    <header
      className={cn(
        schemeClass,
        "z-40 border-b transition-[border-color,box-shadow] duration-300",
        sticky ? "sticky top-0" : "relative",
        scrolled && sticky ? "border-border shadow-[0_10px_30px_-24px_rgba(0,0,0,0.4)]" : "border-transparent",
      )}
    >
      <div className="page-width grid h-[72px] grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="flex min-w-0 items-center gap-8">
          <button type="button" className={cn(iconButton, "-ml-2 lg:hidden")} aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Menu className="size-5" strokeWidth={1.6} />
          </button>
          {layout === "logo-left" && <div className="hidden lg:block">{brand}</div>}
          {nav}
        </div>
        <div className={cn("justify-self-center", layout === "logo-left" && "lg:hidden")}>{brand}</div>
        {actions}
      </div>

      {searchOpen && (
        <div className={cn(schemeClass, "absolute inset-x-0 top-0 z-50 border-b border-border shadow-[0_30px_60px_-30px_rgba(0,0,0,0.35)]")}>
          <div className="page-width py-5">
            <PredictiveSearch onClose={() => setSearchOpen(false)} />
          </div>
        </div>
      )}
      {searchOpen && (
        <button
          type="button"
          aria-label="Close search"
          tabIndex={-1}
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 top-[72px] -z-10 cursor-default bg-black/20"
        />
      )}

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[88vw] max-w-sm gap-0">
          <SheetHeader className="border-b border-border px-6 py-5">
            <SheetTitle className="font-heading text-2xl">{storeName}</SheetTitle>
          </SheetHeader>
          <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-6 py-4">
            <ul className="divide-y divide-border">
              {menu.map((item) => (
                <li key={item.title} className="py-1">
                  {item.items.length > 0 ? (
                    <details className="group/m">
                      <summary className="flex cursor-pointer list-none items-center justify-between py-3 text-lg [&::-webkit-details-marker]:hidden">
                        {item.title}
                        <ChevronDown className="size-4 transition-transform group-open/m:rotate-180" />
                      </summary>
                      <ul className="pb-3 pl-3">
                        <li>
                          <Link href={item.href} onClick={() => setMenuOpen(false)} className="block py-2 text-muted-foreground">
                            View all
                          </Link>
                        </li>
                        {item.items.map((child) => (
                          <li key={child.title}>
                            <Link href={child.href} onClick={() => setMenuOpen(false)} className="block py-2 text-muted-foreground">
                              {child.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link href={item.href} onClick={() => setMenuOpen(false)} className="block py-3 text-lg">
                      {item.title}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t border-border px-6 py-5">
            <Link href={user ? "/account" : "/login"} onClick={() => setMenuOpen(false)} className="flex items-center gap-3 text-sm">
              <User className="size-4" /> {user ? "Account" : "Log in"}
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

function CartCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute top-1 right-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-foreground px-1 text-[10px] leading-[18px] font-medium text-background tabular-nums">
      {count}
    </span>
  );
}
