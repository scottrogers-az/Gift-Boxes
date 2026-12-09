import type { MetadataRoute } from "next";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { isSellerDeployment } from "@/config/landing";
import { SELLER_SITEMAP_PATHS } from "@/config/seller-paths";
import { listCollections, listProducts } from "@/features/products/server/storefront";
import { getPasswordGateState } from "@/features/settings/server/storefront-password";

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

const STATIC_ROUTES = [
  { path: "", priority: 1.0, changeFrequency: "weekly" as const },
  { path: "/collections/all", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/collections", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/policies/terms-of-service", priority: 0.3, changeFrequency: "yearly" as const },
  { path: "/policies/privacy-policy", priority: 0.3, changeFrequency: "yearly" as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();
  const now = new Date();

  // With LANDING_VARIANT "main" the storefront is a noindex preview, so only the sales pages are listed.
  const routes = isSellerDeployment()
    ? [
        ...STATIC_ROUTES.filter((r) => r.path === ""),
        ...SELLER_SITEMAP_PATHS.map((path) => ({ path, priority: 0.8, changeFrequency: "monthly" as const })),
      ]
    : STATIC_ROUTES;

  const entries: MetadataRoute.Sitemap = routes.map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  if (!isSellerDeployment() && isAdminConfigured() && !(await getPasswordGateState()).enabled) {
    const [{ products }, collections] = await Promise.all([listProducts(), listCollections()]);
    for (const product of products) {
      entries.push({
        url: `${baseUrl}/products/${product.handle}`,
        lastModified: new Date(product.updatedAt),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
    for (const collection of collections) {
      entries.push({
        url: `${baseUrl}/collections/${collection.handle}`,
        lastModified: new Date(collection.updatedAt),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  }

  return entries;
}
