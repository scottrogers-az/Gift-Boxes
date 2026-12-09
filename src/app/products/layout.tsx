import type { Metadata } from "next";
import { isSellerDeployment } from "@/config/landing";

export const metadata: Metadata = isSellerDeployment()
  ? { robots: { index: false, follow: false } }
  : {};

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
