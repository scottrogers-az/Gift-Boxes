// This store has no seller-only routes; src/middleware.ts, src/app/robots.ts, src/app/sitemap.ts and
// src/components/providers.tsx read these.
export const SELLER_ONLY_PUBLIC_PATHS: string[] = [];
export const SELLER_STORE_HOME = "/";
export const SELLER_NOINDEX_PATHS: string[] = [];
export const SELLER_SITEMAP_PATHS: string[] = [];
export const isSellerSalesPage: (pathname: string) => boolean = () => false;
export const SELLER_ICONS: { icon: { url: string; type?: string; sizes?: string }[]; apple: string } | null = null;
