import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";

export const metadata: Metadata = { title: "Subscription", robots: { index: false, follow: false } };

export default function SubscribeLayout({ children }: { children: React.ReactNode }) {
  return (
    <StorefrontLayout>
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:py-24">{children}</div>
    </StorefrontLayout>
  );
}
