import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getJobsStatus } from "@/features/jobs/server/schedules";
import { BackgroundJobsPanel } from "@/features/jobs/components/background-jobs-panel";

export default async function BackgroundJobsSettingsPage() {
  await requirePermission("settings");
  const status = await getJobsStatus();
  return (
    <AdminPage title="Background jobs" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <BackgroundJobsPanel initial={status} />
    </AdminPage>
  );
}
