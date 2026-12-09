import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { stripHtml } from "@/features/products/sanitize-html";
import { featuredImage, isVariantAvailable } from "@/features/products/variants";
import { fromMinor } from "@/lib/money";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";
import type { Product } from "@/features/products/types";
import { getProductByHandle, getStorefrontProductById } from "@/features/products/server/storefront";
import { getProductReviews, ratingSummary } from "@/features/reviews/server/reviews";

type Params = Promise<{ handle: string }>;

function describe(product: Product): string | undefined {
  return product.seo.description || stripHtml(product.descriptionHtml).slice(0, 160) || undefined;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const product = await getProductByHandle(decodeURIComponent((await params).handle));
  if (!product) return {};
  const image = featuredImage(product);
  const title = product.seo.title || product.title;
  const description = describe(product);
  const images = image ? [{ url: image.src, alt: image.alt || product.title, width: image.width, height: image.height }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/products/${product.handle}` },
    openGraph: { title, description, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description },
  };
}

function productJsonLd(product: Product, currency: string, url: string, rating: { average: number; count: number }) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: describe(product),
    image: product.media.map((m) => new URL(m.src, url).toString()),
    brand: product.vendor ? { "@type": "Brand", name: product.vendor } : undefined,
    sku: product.variants[0]?.sku ?? undefined,
    aggregateRating:
      rating.count > 0
        ? { "@type": "AggregateRating", ratingValue: rating.average.toFixed(1), reviewCount: rating.count }
        : undefined,
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      price: fromMinor(v.price, currency).toFixed(2),
      priceCurrency: currency,
      sku: v.sku ?? undefined,
      availability: isVariantAvailable(v) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: new URL(`/products/${product.handle}`, url).toString(),
    })),
  };
}

export default async function ProductPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview();
  const handle = decodeURIComponent((await params).handle);
  const product = await getProductByHandle(handle);
  if (!product) {
    const byId = await getStorefrontProductById(handle);
    if (byId) permanentRedirect(`/products/${byId.handle}`);
    notFound();
  }
  const [context, { currencyCode }, reviews] = await Promise.all([
    storefrontContext("product", await searchParams, { product }),
    getStoreSettings(),
    getProductReviews(product.id),
  ]);
  const jsonLd = productJsonLd(
    product,
    currencyCode,
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    ratingSummary(reviews),
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <TemplatePage context={context} />
    </>
  );
}
