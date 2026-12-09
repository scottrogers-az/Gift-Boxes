import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { stripHtml } from "@/features/products/sanitize-html";
import { getCollectionByHandle } from "@/features/collections/server/storefront";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";

type Params = Promise<{ handle: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const handle = decodeURIComponent((await params).handle);
  if (handle === "all") {
    return { title: "All products", alternates: { canonical: "/collections/all" } };
  }
  const collection = await getCollectionByHandle(handle);
  if (!collection) return {};
  const title = collection.seo.title || collection.title;
  const description = collection.seo.description || stripHtml(collection.descriptionHtml).slice(0, 160) || undefined;
  const images = collection.image ? [{ url: collection.image.src, alt: collection.image.alt || collection.title }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/collections/${collection.handle}` },
    openGraph: { title, description, images },
  };
}

export default async function CollectionPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview();
  const handle = decodeURIComponent((await params).handle);
  // Shopify's built-in "all" collection.
  const collection = handle === "all" ? null : await getCollectionByHandle(handle);
  if (handle !== "all" && !collection) notFound();
  return <TemplatePage context={await storefrontContext("collection", await searchParams, { collection })} />;
}
