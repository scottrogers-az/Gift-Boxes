import { storefrontContext } from "@/features/themes/render";
import type { SearchParams } from "@/features/themes/section-contract";
import { TemplatePage } from "./storefront-shell";

/** The storefront home (index template), served at `storeHomeHref()`. */
export async function StorefrontHome({ searchParams }: { searchParams: SearchParams }) {
  return <TemplatePage context={await storefrontContext("index", searchParams)} />;
}
