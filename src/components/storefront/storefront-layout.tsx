import { storefrontContext } from "@/features/themes/render";
import { StorefrontShell } from "./storefront-shell";

/** Theme header, footer and styles around any storefront content that isn't a JSON template. */
export async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return <StorefrontShell context={await storefrontContext("page")}>{children}</StorefrontShell>;
}
