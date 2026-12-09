import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { DashboardShell } from "@/components/dashboard/shell";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStorefrontPreview({ passwordGate: false });
  return <DashboardShell title="My Account">{children}</DashboardShell>;
}
