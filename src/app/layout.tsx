import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import { SELLER_ICONS } from "@/config/seller-paths";
import type { StoreTools } from "@/components/storefront/store-tools-context";
import { getFreeShippingBarSettings, getProductBadgeSettings } from "@/features/not-plugins/server/settings";
import { cardBadgeSettings } from "@/features/not-plugins/product-badges";
import { topBestSellerIds } from "@/features/orders/server/best-sellers";
import { CrispChat } from "@/components/landing/crisp-chat";
import { CurrencyProvider } from "@/context/currency-context";
import { StoreNameProvider } from "@/components/storefront/theme-context";
import { themeFontVariables } from "@/features/themes/fonts";
import { getPublishedTheme } from "@/features/themes/server/theme";
import { settingText } from "@/features/themes/settings";
import {
  getCheckoutSettings,
  getOnlineStorePreferences,
  getStoreSettings,
} from "@/features/settings/server/loaders";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

function metadataBase(): URL | undefined {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
  } catch {
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const [prefs, store, theme] = await Promise.all([
    getOnlineStorePreferences(),
    getStoreSettings(),
    getPublishedTheme(),
  ]);
  const favicon = settingText(theme.settings, "favicon");
  const title = prefs.title || store.name;
  const description = prefs.metaDescription || undefined;
  const images = prefs.socialImage
    ? [
        {
          url: prefs.socialImage.src,
          alt: prefs.socialImage.alt,
          width: prefs.socialImage.width,
          height: prefs.socialImage.height,
        },
      ]
    : undefined;

  return {
    metadataBase: metadataBase(),
    title: { default: title, template: `%s | ${store.name}` },
    description,
    openGraph: { siteName: store.name, title, description, images, type: "website" },
    twitter: { card: images ? "summary_large_image" : "summary", title, description },
    ...(SELLER_ICONS ? { icons: SELLER_ICONS } : favicon ? { icons: { icon: favicon } } : {}),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [{ currencyCode, name }, checkout, badges, freeShippingBar] = await Promise.all([
    getStoreSettings(),
    getCheckoutSettings(),
    getProductBadgeSettings(),
    getFreeShippingBarSettings(),
  ]);
  const storeTools: StoreTools = {
    badges: cardBadgeSettings(badges),
    bestsellerIds: badges.bestseller ? await topBestSellerIds(badges.bestsellerCount) : [],
    freeShippingBar: freeShippingBar.enabled ? freeShippingBar : null,
  };
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${themeFontVariables}`}
    >
      <body className="antialiased">
        <CurrencyProvider currencyCode={currencyCode}>
          <StoreNameProvider name={name}>
            <Providers marketingOptInDefault={checkout.marketingConsentDefault} storeTools={storeTools}>{children}</Providers>
          </StoreNameProvider>
        </CurrencyProvider>
        <CrispChat />
      </body>
    </html>
  );
}
