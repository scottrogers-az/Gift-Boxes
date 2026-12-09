import type { Metadata } from "next";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";

export const metadata: Metadata = {
  title: "Collections",
  description: "Browse the store by collection.",
  alternates: { canonical: "/collections" },
};

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview();
  return <TemplatePage context={await storefrontContext("collections", await searchParams)} />;
}
