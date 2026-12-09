"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/context/auth-context";
import { CartProvider } from "@/context/cart-context";
import { WishlistProvider } from "@/context/wishlist-context";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { SalesPop } from "@/components/sales-pop/sales-pop";
import { CookieConsent } from "@/components/landing/cookie-consent";
import { StoreModals } from "@/components/landing/store-modals";
import { MarketingOptInProvider } from "@/features/checkout/components/marketing-opt-in";
import { CampaignClickTracker } from "@/features/email/components/click-tracker";
import {
  StoreToolsProvider,
  type StoreTools,
} from "@/components/storefront/store-tools-context";
import { isSellerSalesPage } from "@/config/seller-paths";

export function Providers({
  marketingOptInDefault,
  storeTools,
  children,
}: {
  marketingOptInDefault: boolean;
  storeTools: StoreTools;
  children: React.ReactNode;
}) {
  // Storefront widgets (sales pop, sale/exit popups) stay out of the admin.
  const pathname = usePathname() ?? "";
  const storefront = !pathname.startsWith("/admin");
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <StoreToolsProvider value={storeTools}>
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>
              <MarketingOptInProvider defaultChecked={marketingOptInDefault}>
                {children}
                <CartDrawer />
                {storefront && !isSellerSalesPage(pathname) && <SalesPop />}
                {storefront && !isSellerSalesPage(pathname) && <StoreModals />}
                <CookieConsent />
                <CampaignClickTracker />
              </MarketingOptInProvider>
            </CartProvider>
          </WishlistProvider>
        </AuthProvider>
      </StoreToolsProvider>
    </ThemeProvider>
  );
}
