import type { IsoDateTime } from "@/features/shared/types";

export type StaffRole = "owner" | "staff";

export type StaffStatus = "active" | "removed";

export type StaffPermission =
  | "orders"
  | "products"
  | "inventory"
  | "customers"
  | "discounts"
  | "content"
  | "online_store"
  | "marketing"
  | "analytics"
  | "settings"
  | "staff";

/** `"*"` grants every permission and is reserved for the owner. */
export type PermissionGrant = StaffPermission | "*";

/** Shape of the Firebase custom claims this app sets. UI hints only; the server re-checks `staff/{uid}`. */
export interface StaffClaims {
  role?: StaffRole;
  permissions?: PermissionGrant[];
}

export interface StaffMember {
  uid: string;
  email: string;
  displayName: string | null;
  role: StaffRole;
  permissions: PermissionGrant[];
  status: StaffStatus;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
}

export interface StaffInvite {
  id: string;
  email: string;
  permissions: StaffPermission[];
  invitedByUid: string;
  expiresAt: IsoDateTime | null;
  acceptedAt: IsoDateTime | null;
  acceptedByUid: string | null;
  revokedAt: IsoDateTime | null;
  createdAt: IsoDateTime | null;
}

export interface StaffAccess {
  uid: string;
  email: string | null;
  role: StaffRole;
  permissions: PermissionGrant[];
}
