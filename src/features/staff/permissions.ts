import type {
  PermissionGrant,
  StaffPermission,
  StaffRole,
} from "@/features/staff/types";

export const STAFF_PERMISSION_OPTIONS: {
  value: StaffPermission;
  label: string;
  description: string;
}[] = [
  { value: "orders", label: "Orders", description: "View, fulfil and refund orders" },
  { value: "products", label: "Products", description: "Create and edit products and collections" },
  { value: "inventory", label: "Inventory", description: "Adjust stock levels" },
  { value: "customers", label: "Customers", description: "View and edit customers" },
  { value: "discounts", label: "Discounts", description: "Create and manage discount codes" },
  { value: "content", label: "Content", description: "Pages, menus and files" },
  { value: "online_store", label: "Online Store", description: "Themes and preferences" },
  { value: "marketing", label: "Marketing", description: "Reviews, popups, banners and promo SMS" },
  { value: "analytics", label: "Analytics", description: "View reports and dashboards" },
  { value: "settings", label: "Settings", description: "Store settings, payments, shipping and taxes" },
  { value: "staff", label: "Users and permissions", description: "Invite and remove staff" },
];

const VALID = new Set<string>(STAFF_PERMISSION_OPTIONS.map((o) => o.value));

export function isStaffPermission(value: unknown): value is StaffPermission {
  return typeof value === "string" && VALID.has(value);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return value === "owner" || value === "staff";
}

export function hasPermission(
  role: StaffRole | null | undefined,
  grants: readonly PermissionGrant[] | null | undefined,
  scope: StaffPermission,
): boolean {
  if (role === "owner") return true;
  if (role !== "staff" || !grants) return false;
  return grants.includes("*") || grants.includes(scope);
}
