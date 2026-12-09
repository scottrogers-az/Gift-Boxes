import { AdminPage } from "@/components/admin/admin-page";
import { ReviewManager } from "@/components/dashboard/review-manager";
import { requirePermission } from "@/features/staff/server/access";

export default async function ReviewsPage() {
  await requirePermission("marketing");
  return (
    <AdminPage
      title="Product reviews"
      subtitle="Approve, reject and manage customer reviews."
      backHref="/admin/marketing"
      backLabel="Marketing"
    >
      <ReviewManager />
    </AdminPage>
  );
}
