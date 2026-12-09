import type { MetadataRoute } from "next";
import { SELLER_NOINDEX_PATHS } from "@/config/seller-paths";

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/account", "/api", "/login", "/signup", ...SELLER_NOINDEX_PATHS],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
