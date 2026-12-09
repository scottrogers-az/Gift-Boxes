import type { Metadata } from "next";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";

export const metadata: Metadata = {
  title: "Your cart",
  robots: { index: false, follow: true },
};

export default async function CartPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview();
  return <TemplatePage context={await storefrontContext("cart", await searchParams)} />;
}
