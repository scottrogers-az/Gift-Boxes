import { TemplatePage } from "@/components/storefront/storefront-shell";
import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";

/** Text pages and policies, rendered with the theme's page template. `html` must come from renderMarkdown. */
export async function StorefrontArticle({
  title,
  html,
  searchParams,
}: {
  title: string;
  html: string;
  searchParams?: SearchParams;
}) {
  return <TemplatePage context={await storefrontContext("page", searchParams, { page: { title, html } })} />;
}
