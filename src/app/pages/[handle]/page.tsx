import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSellerDeployment } from "@/config/landing";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { getPageByHandle } from "@/features/content/server/pages";
import { markdownToPlainText, renderMarkdown } from "@/features/content/markdown";
import { StorefrontArticle } from "@/features/content/components/storefront-article";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getPageByHandle((await params).handle);
  if (!page) return {};
  const description =
    page.seo.description ?? (markdownToPlainText(page.body).replace(/\s+/g, " ").slice(0, 160) || undefined);
  return {
    title: page.seo.title || page.title,
    description,
    alternates: { canonical: `/pages/${page.handle}` },
    ...(isSellerDeployment() ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function StorePage({ params, searchParams }: Props) {
  await requireStorefrontPreview();
  const [page, query] = await Promise.all([getPageByHandle((await params).handle), searchParams]);
  if (!page) {
    // not-found.tsx can't read the preview flag, so the editor previews the 404 draft here.
    const context = await storefrontContext("404", query);
    if (context.preview) return <TemplatePage context={context} />;
    notFound();
  }
  return <StorefrontArticle title={page.title} html={renderMarkdown(page.body)} searchParams={query} />;
}
