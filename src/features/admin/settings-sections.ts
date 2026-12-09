import {
  Bell,
  Clock,
  CreditCard,
  FileText,
  Mail,
  PackageSearch,
  Receipt,
  ShoppingCart,
  Store,
  Truck,
  UserCog,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { StaffPermission } from "@/features/staff/types";

export interface SettingsSection {
  slug: string;
  title: string;
  description: string;
  icon: LucideIcon;
  permission: StaffPermission;
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { slug: "general", title: "General", description: "Store details, currency, time zone and units", icon: Store, permission: "settings" },
  { slug: "users", title: "Users and permissions", description: "Invite staff and manage what they can access", icon: UserCog, permission: "staff" },
  { slug: "payments", title: "Payments", description: "Connect Stripe, and optionally PayPal, to accept payments", icon: CreditCard, permission: "settings" },
  { slug: "checkout", title: "Checkout", description: "Customer contact, accounts and address fields", icon: ShoppingCart, permission: "settings" },
  { slug: "fulfillment", title: "Fulfilment", description: "Own inventory, dropshipping or print on demand", icon: PackageSearch, permission: "settings" },
  { slug: "shipping", title: "Shipping and delivery", description: "Shipping zones, rates and free-shipping thresholds", icon: Truck, permission: "settings" },
  { slug: "taxes", title: "Taxes and duties", description: "How taxes are calculated at checkout", icon: Receipt, permission: "settings" },
  { slug: "marketing-email", title: "Marketing email", description: "Sender, double opt-in and the email footer address", icon: Mail, permission: "settings" },
  { slug: "notifications", title: "Notifications", description: "Order, shipping and customer email templates", icon: Bell, permission: "settings" },
  { slug: "integrations", title: "Integrations", description: "Slack notifications and webhooks for Zapier, Make and more", icon: Webhook, permission: "settings" },
  { slug: "policies", title: "Policies", description: "Refund, privacy, terms and shipping policies", icon: FileText, permission: "settings" },
  { slug: "background-jobs", title: "Background jobs", description: "QStash schedules for recurring jobs such as supplier sync", icon: Clock, permission: "settings" },
];
