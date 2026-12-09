import type { NextConfig } from "next";
import { isSellerDeployment } from "./src/config/landing";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "**.firebasestorage.app" },
    ],
  },
  // Only the store itself may frame its pages (the theme editor's preview iframe).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
  // The seller site serves its own favicon at /favicon.ico (browsers that ignore the SVG icon link).
  async rewrites() {
    return {
      beforeFiles: isSellerDeployment() ? [{ source: "/favicon.ico", destination: "/seller/favicon.ico" }] : [],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/dashboard", destination: "/account", permanent: true },
      { source: "/dashboard/account", destination: "/account", permanent: true },
      { source: "/dashboard/orders", destination: "/account/orders", permanent: true },
      { source: "/dashboard/wishlist", destination: "/account/wishlist", permanent: true },
      { source: "/dashboard/products", destination: "/admin/products", permanent: true },
      { source: "/dashboard/reviews", destination: "/admin/marketing/reviews", permanent: true },
      { source: "/dashboard/settings", destination: "/admin/settings", permanent: true },
    ];
  },
};

export default nextConfig;
