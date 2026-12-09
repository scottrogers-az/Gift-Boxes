import type { Metadata } from "next";
import { after } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireStaff } from "@/features/staff/server/access";
import { getStoreName } from "@/features/settings/server/loaders";
import { reportHeartbeat } from "@/features/telemetry/server/report";
import { ensureQStashSchedulesDaily } from "@/features/jobs/server/schedules";
import { publicAppUrl } from "@/lib/qstash/client";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await requireStaff();
  const storeName = await getStoreName();
  after(() => reportHeartbeat("daily"));
  // Resolved here: request headers aren't readable inside after() in a Server Component.
  const appUrl = await publicAppUrl();
  after(() => ensureQStashSchedulesDaily(appUrl));

  return (
    <AdminShell
      storeName={storeName}
      role={access.role}
      permissions={access.permissions}
      email={access.email}
    >
      {children}
    </AdminShell>
  );
}
