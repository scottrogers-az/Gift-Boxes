import Link from "next/link";
import {
  BellRing,
  ChevronRight,
  LogOut,
  MessageSquareHeart,
  PanelBottom,
  Layers,
  Truck,
  Tag,
  PackageCheck,
  type LucideIcon,
} from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { requirePermission } from "@/features/staff/server/access";

const TOOLS: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}[] = [
  {
    href: "/admin/not-plugins/exit-popup",
    icon: LogOut,
    title: "Exit popup",
    description: "Catch visitors as they're about to leave",
  },
  {
    href: "/admin/not-plugins/sales-pop",
    icon: BellRing,
    title: "Sales pop",
    description: "Show recent purchases as social proof",
  },
  {
    href: "/admin/not-plugins/sticky-add-to-cart",
    icon: PanelBottom,
    title: "Sticky add to cart",
    description: "Keep Add to cart in view as shoppers scroll a product page",
  },
  {
    href: "/admin/not-plugins/review-requests",
    icon: MessageSquareHeart,
    title: "Review requests",
    description: "Ask customers to review their order after it arrives",
  },
  {
    href: "/admin/not-plugins/quantity-breaks",
    icon: Layers,
    title: "Quantity breaks",
    description: "Buy more, save more: tiered discounts for multiple items",
  },
  {
    href: "/admin/not-plugins/free-shipping-bar",
    icon: Truck,
    title: "Free shipping bar",
    description: "Show how much more to spend for free shipping in the cart",
  },
  {
    href: "/admin/not-plugins/product-badges",
    icon: Tag,
    title: "Product badges",
    description: "Sale, low stock and bestseller labels, plus trust badges",
  },
  {
    href: "/admin/not-plugins/back-in-stock",
    icon: PackageCheck,
    title: "Back in stock",
    description: "Email shoppers when a sold-out variant is available again",
  },
];

export default async function NotPluginsPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Not Plugins"
      subtitle="Built-in store tools. Nothing to install."
    >
      <AdminCard title="Tools" padded={false}>
        <ul className="border-t">
          {TOOLS.map(({ href, icon: Icon, title, description }) => (
            <li key={href} className="border-b last:border-b-0">
              <Link
                href={href}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="text-muted-foreground block text-[13px]">
                    {description}
                  </span>
                </span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </AdminCard>
    </AdminPage>
  );
}
