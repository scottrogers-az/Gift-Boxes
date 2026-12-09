import type { Metadata } from "next";
import Link from "next/link";
import { isSellerDeployment } from "@/config/landing";
import { getSellerSettings } from "@/features/seller/settings";
import { TemplatePage } from "@/components/storefront/storefront-shell";
import { storefrontContext } from "@/features/themes/render";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  // While the storefront preview is off, a 404 must not reveal the store.
  if (isSellerDeployment() && !(await getSellerSettings()).storefrontPreview) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <Link href="/" className="text-sm underline underline-offset-4">
          Go home
        </Link>
      </main>
    );
  }
  return <TemplatePage context={await storefrontContext("404")} />;
}
