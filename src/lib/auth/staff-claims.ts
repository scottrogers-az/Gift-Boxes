import type { User } from "firebase/auth";
import { isStaffPermission, isStaffRole } from "@/features/staff/permissions";
import type { PermissionGrant, StaffRole } from "@/features/staff/types";

export async function readStaffClaims(
  user: User,
): Promise<{ role: StaffRole | null; permissions: PermissionGrant[] }> {
  try {
    const { claims } = await user.getIdTokenResult();
    const role = isStaffRole(claims.role) ? claims.role : null;
    const permissions = Array.isArray(claims.permissions)
      ? claims.permissions.filter(
          (p): p is PermissionGrant => p === "*" || isStaffPermission(p),
        )
      : [];
    return { role, permissions: role ? permissions : [] };
  } catch {
    return { role: null, permissions: [] };
  }
}
