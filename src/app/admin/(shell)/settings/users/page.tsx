import { AdminPage } from "@/components/admin/admin-page";
import { StaffManager } from "@/features/staff/components/staff-manager";
import { requirePermission } from "@/features/staff/server/access";
import { listPendingInvites, listStaff } from "@/features/staff/server/firestore";

export default async function UsersAndPermissionsPage() {
  const access = await requirePermission("staff");
  const [staff, invites] = await Promise.all([listStaff(), listPendingInvites()]);

  return (
    <AdminPage
      title="Users and permissions"
      backHref="/admin/settings"
      backLabel="Settings"
    >
      <StaffManager
        staff={staff}
        invites={invites}
        viewer={{ uid: access.uid, role: access.role, permissions: access.permissions }}
      />
    </AdminPage>
  );
}
