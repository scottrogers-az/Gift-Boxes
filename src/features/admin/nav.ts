import {
  Blocks,
  FileText,
  Home,
  Inbox,
  Megaphone,
  Percent,
  Settings,
  Store,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { isSellerDeployment } from "@/config/landing";
import { SELLER_NAV } from "@/features/seller/nav";
import { hasPermission } from "@/features/staff/permissions";
import type {
  PermissionGrant,
  StaffPermission,
  StaffRole,
} from "@/features/staff/types";

export interface AdminNavLink {
  label: string;
  href: string;
  permission?: StaffPermission;
}

export interface AdminNavItem extends AdminNavLink {
  icon: LucideIcon;
  /** Extra path prefixes that mark this section active (e.g. Collections under Products). */
  matches?: string[];
  children?: AdminNavLink[];
}

export const ADMIN_NAV: AdminNavItem[] = [
  { label: "Home", href: "/admin", icon: Home },
  { label: "Orders", href: "/admin/orders", icon: Inbox, permission: "orders" },
  {
    label: "Products",
    href: "/admin/products",
    icon: Tag,
    permission: "products",
    matches: ["/admin/collections"],
    children: [
      { label: "Collections", href: "/admin/collections", permission: "products" },
      { label: "Inventory", href: "/admin/products/inventory", permission: "inventory" },
    ],
  },
  { label: "Customers", href: "/admin/customers", icon: Users, permission: "customers" },
  {
    label: "Content",
    href: "/admin/content",
    icon: FileText,
    permission: "content",
    children: [
      { label: "Menus", href: "/admin/content/menus", permission: "content" },
      { label: "Files", href: "/admin/content/files", permission: "content" },
    ],
  },
  { label: "Discounts", href: "/admin/discounts", icon: Percent, permission: "discounts" },
  {
    label: "Online Store",
    href: "/admin/online-store",
    icon: Store,
    permission: "online_store",
    children: [
      { label: "Themes", href: "/admin/online-store/themes", permission: "online_store" },
      { label: "Preferences", href: "/admin/online-store/preferences", permission: "online_store" },
    ],
  },
  {
    label: "Marketing",
    href: "/admin/marketing",
    icon: Megaphone,
    permission: "marketing",
    children: [
      { label: "Campaigns", href: "/admin/marketing/campaigns", permission: "marketing" },
      { label: "Automations", href: "/admin/marketing/automations", permission: "marketing" },
    ],
  },
  {
    label: "Not Plugins",
    href: "/admin/not-plugins",
    icon: Blocks,
    permission: "marketing",
    children: [
      { label: "Exit popup", href: "/admin/not-plugins/exit-popup", permission: "marketing" },
      { label: "Sales pop", href: "/admin/not-plugins/sales-pop", permission: "marketing" },
      { label: "Sticky add to cart", href: "/admin/not-plugins/sticky-add-to-cart", permission: "marketing" },
      { label: "Review requests", href: "/admin/not-plugins/review-requests", permission: "marketing" },
      { label: "Quantity breaks", href: "/admin/not-plugins/quantity-breaks", permission: "discounts" },
      { label: "Free shipping bar", href: "/admin/not-plugins/free-shipping-bar", permission: "marketing" },
      { label: "Product badges", href: "/admin/not-plugins/product-badges", permission: "marketing" },
      { label: "Back in stock", href: "/admin/not-plugins/back-in-stock", permission: "marketing" },
    ],
  },
  ...(isSellerDeployment() ? SELLER_NAV : []),
];

// Visible to all staff; the settings index lists only the sections each person can open.
export const ADMIN_SETTINGS_NAV: AdminNavItem = {
  label: "Settings",
  href: "/admin/settings",
  icon: Settings,
};

export interface NavViewer {
  role: StaffRole;
  permissions: PermissionGrant[];
}

function canSee(link: AdminNavLink, viewer: NavViewer): boolean {
  return !link.permission || hasPermission(viewer.role, viewer.permissions, link.permission);
}

export function visibleNav(items: AdminNavItem[], viewer: NavViewer): AdminNavItem[] {
  return items
    .filter((item) => canSee(item, viewer))
    .map((item) => ({
      ...item,
      children: item.children?.filter((child) => canSee(child, viewer)),
    }));
}

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isNavItemActive(item: AdminNavItem, pathname: string): boolean {
  if (item.href === "/admin") return pathname === "/admin";
  return [item.href, ...(item.matches ?? [])].some((href) => isUnder(pathname, href));
}

export function isNavLinkActive(link: AdminNavLink, pathname: string): boolean {
  return isUnder(pathname, link.href);
}
