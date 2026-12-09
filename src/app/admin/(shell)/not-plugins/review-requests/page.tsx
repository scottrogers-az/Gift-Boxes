import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getReviewRequestSettings } from "@/features/not-plugins/server/settings";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { isEmailConfigured } from "@/features/notifications/server/send";
import { reviewRequestCounts } from "@/features/reviews/server/requests";
import { ReviewRequestsForm } from "@/features/not-plugins/components/review-requests-form";

export default async function ReviewRequestsPage() {
  await requirePermission("marketing");
  const [settings, counts, qstashVerified] = await Promise.all([
    getReviewRequestSettings(),
    reviewRequestCounts().catch(() => ({ scheduled: 0, sent: 0, due: 0 })),
    isQStashVerified(),
  ]);
  return (
    <AdminPage
      title="Review requests"
      backHref="/admin/not-plugins"
      backLabel="Not Plugins"
      width="narrow"
    >
      <ReviewRequestsForm
        initial={settings}
        counts={counts}
        qstashVerified={qstashVerified}
        emailConfigured={isEmailConfigured()}
      />
    </AdminPage>
  );
}
