import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { requirePermission } from "@/features/staff/server/access";
import { getPolicies } from "@/features/settings/server/loaders";
import { POLICY_HANDLES } from "@/features/content/types";

export default async function PoliciesPage() {
  await requirePermission("settings");
  const policies = await getPolicies();

  return (
    <AdminPage title="Policies" backHref="/admin/settings" backLabel="Settings" width="narrow">
      <AdminCard
        title="Store policies"
        description="Policies are linked in your store footer and shown at /policies. Empty policies are hidden."
        padded={false}
      >
        <ul className="divide-y border-t">
          {POLICY_HANDLES.map((handle) => {
            const policy = policies[handle];
            return (
              <li key={handle}>
                <Link
                  href={`/admin/settings/policies/${handle}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{policy.title}</span>
                    <span className="block text-[13px] text-muted-foreground">/policies/{handle}</span>
                  </span>
                  {policy.body.trim() ? <AdminBadge tone="success">Published</AdminBadge> : <AdminBadge>Empty</AdminBadge>}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      </AdminCard>
    </AdminPage>
  );
}
