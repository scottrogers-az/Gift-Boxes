import type { Metadata } from "next";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storefrontContext } from "@/features/themes/render";
import { searchParam, type SearchParams } from "@/features/themes/section-contract";

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = searchParam(await searchParams, "q").trim().slice(0, 100);
  return {
    title: q ? `Search: ${q}` : "Search",
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ searchParams }: Props) {
  await requireStorefrontPreview();
  return <TemplatePage context={await storefrontContext("search", await searchParams)} />;
}
