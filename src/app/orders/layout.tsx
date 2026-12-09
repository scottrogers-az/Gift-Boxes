import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <StorefrontLayout>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">{children}</div>
    </StorefrontLayout>
  );
}
