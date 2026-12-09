import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/admin/empty-state";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { requirePermission } from "@/features/staff/server/access";
import { listCampaignSummaries, listSavedTemplates } from "@/features/email/server/repo";
import { STARTER_TEMPLATES } from "@/features/email/templates";
import { CAMPAIGN_STATUS } from "@/features/email/labels";
import { NewCampaignButton, type TemplateOption } from "@/features/email/components/new-campaign-button";
import { EmailWizardButton } from "@/features/email/components/email-wizard-button";

// The Email Wizard's server actions run on this route: writing takes up to a couple of minutes.
export const maxDuration = 300;

export default async function CampaignsPage() {
  await requirePermission("marketing");
  const [campaigns, saved] = isAdminConfigured() ? await Promise.all([listCampaignSummaries(), listSavedTemplates()]) : [[], []];
  const templates: TemplateOption[] = [
    ...STARTER_TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description })),
    ...saved.map((t) => ({ id: `saved:${t.id}`, name: t.name, description: "Saved template", saved: true })),
  ];

  return (
    <AdminPage
      title="Email campaigns"
      subtitle="Design branded emails and send them to your subscribers."
      backHref="/admin/marketing"
      backLabel="Marketing"
      primaryAction={<NewCampaignButton templates={templates} />}
      secondaryActions={<EmailWizardButton />}
    >
      <AdminCard padded={false}>
        {campaigns.length === 0 ? (
          <EmptyState
            heading="Send your first email campaign"
            description="Start from a template, add your products and a discount, and send it to everyone who's subscribed."
          />
        ) : (
          <ul>
            {campaigns.map((c) => {
              const status = CAMPAIGN_STATUS[c.status];
              return (
                <li key={c.id} className="border-b last:border-b-0">
                  <Link
                    href={`/admin/marketing/campaigns/${c.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{c.name}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {c.subject || "No subject yet"}
                        {c.stats.recipients > 0 && ` · ${c.stats.sent} of ${c.stats.recipients} sent`}
                      </span>
                    </span>
                    <span className="hidden text-xs text-muted-foreground sm:block">
                      {new Date(c.updatedAt).toLocaleDateString()}
                    </span>
                    <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </AdminCard>
    </AdminPage>
  );
}
