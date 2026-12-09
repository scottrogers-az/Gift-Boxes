import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { StorefrontHome } from "@/components/storefront/home-page";
import type { SearchParams } from "@/features/themes/section-contract";

export default async function HomePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireStorefrontPreview();
  return <StorefrontHome searchParams={await searchParams} />;
}
