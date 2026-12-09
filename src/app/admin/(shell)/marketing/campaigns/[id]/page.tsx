import { notFound, redirect } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { requirePermission } from "@/features/staff/server/access";
import { getCampaign } from "@/features/email/server/repo";
import { buildBaseContext, campaignLinkParams, SAMPLE_VARS } from "@/features/email/server/context";
import { forPreview, renderEmail } from "@/features/email/render";
import { campaignIssues } from "@/features/email/review";
import { CAMPAIGN_STATUS } from "@/features/email/labels";
import { CampaignMenu, CampaignTestSend } from "@/features/email/components/campaign-actions";
import { SendPanel, SendProgress } from "@/features/email/components/send-panel";
import { listSegments } from "@/features/email/server/audience";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { CampaignReport } from "@/features/email/components/campaign-report";
import { listCampaignSummaries } from "@/features/email/server/repo";
import { campaignEventCounts } from "@/features/email/server/events";
import { getStoreSettings } from "@/features/settings/server/loaders";

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requirePermission("marketing");
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  if (campaign.automation) redirect("/admin/marketing/automations");

  const base = await buildBaseContext(campaign.design);
  const { html } = renderEmail(campaign.design, {
    ...base,
    vars: { ...SAMPLE_VARS, shop_name: base.storeName },
    unsubscribeUrl: `${base.appUrl}/unsubscribe`,
    linkParams: campaignLinkParams(campaign),
    previewText: campaign.previewText,
  });
  const isDraft = campaign.status === "draft";
  const issues = isDraft ? campaignIssues(campaign) : [];
  const [segments, qstashVerified, others, store] = await Promise.all([
    isDraft ? listSegments() : Promise.resolve([]),
    isDraft ? isQStashVerified() : Promise.resolve(false),
    isDraft ? listCampaignSummaries() : Promise.resolve([]),
    getStoreSettings(),
  ]);
  const events = isDraft || campaign.status === "scheduled" ? null : await campaignEventCounts(campaign.id);
  const largestPreviousSend = Math.max(0, ...others.filter((c) => c.status === "sent").map((c) => c.stats.recipients));
  const status = CAMPAIGN_STATUS[campaign.status];

  return (
    <AdminPage
      title={campaign.name}
      titleMetadata={<AdminBadge tone={status.tone}>{status.label}</AdminBadge>}
      backHref="/admin/marketing/campaigns"
      backLabel="Email campaigns"
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <AdminCard padded={false}>
          <iframe title="Email preview" sandbox="" srcDoc={forPreview(html)} className="h-[720px] w-full rounded-xl" />
        </AdminCard>
        <div className="space-y-4">
          <AdminCard title="Email">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Subject</dt>
                <dd>{campaign.subject || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Preview text</dt>
                <dd>{campaign.previewText || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Link tracking</dt>
                <dd className="break-all text-[13px]">
                  utm_source={campaign.utm.source}, utm_medium={campaign.utm.medium}, utm_campaign={campaign.utm.campaign}
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              <CampaignMenu campaignId={campaign.id} name={campaign.name} isDraft={campaign.status === "draft"} />
            </div>
          </AdminCard>
          {issues.length > 0 && (
            <AdminCard title="Before you send">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </AdminCard>
          )}
          {isDraft ? (
            <SendPanel
              campaignId={campaign.id}
              segments={segments}
              qstashVerified={qstashVerified}
              blocked={issues.length > 0}
              largestPreviousSend={largestPreviousSend}
            />
          ) : (
            <SendProgress
              campaignId={campaign.id}
              status={campaign.status}
              stats={campaign.stats}
              scheduledAt={campaign.scheduledAt}
              audienceName={campaign.audience.kind === "all" ? "All subscribers" : campaign.audience.segmentName}
              inline={campaign.sendMode === "inline"}
            />
          )}
          {!isDraft && campaign.status !== "scheduled" && (
            <CampaignReport
              stats={{ ...campaign.stats, ...events }}
              currencyCode={store.currencyCode}
              tracking={Boolean(process.env.RESEND_WEBHOOK_SECRET)}
            />
          )}
          <CampaignTestSend campaignId={campaign.id} defaultEmail={access.email ?? ""} />
        </div>
      </div>
    </AdminPage>
  );
}
