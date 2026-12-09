import Link from "next/link";
import { ChevronRight, Mail, Megaphone, MessageSquare, PanelTop, Send, Star, Workflow, type LucideIcon } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { BannerAdmin } from "@/components/dashboard/banner-settings";
import { SalePopupAdmin } from "@/components/dashboard/modal-settings";
import { PromoSmsAdmin } from "@/components/dashboard/promo-sms-admin";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { SubscribersCard } from "@/features/marketing/components/subscribers-card";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { formatMoney } from "@/lib/money";
import { customersCol } from "@/features/customers/server/repo";
import { listCampaignSummaries } from "@/features/email/server/repo";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

async function marketingSummary() {
  if (!isAdminConfigured()) return null;
  const [campaigns, subscribers] = await Promise.all([
    listCampaignSummaries(),
    customersCol()
      .where("emailMarketingConsent.state", "==", "subscribed")
      .count()
      .get()
      .then((s) => s.data().count)
      .catch(() => 0),
  ]);
  const since = Date.now() - MONTH_MS;
  const recent = campaigns.filter((c) => c.sentAt && Date.parse(c.sentAt) >= since);
  return {
    subscribers,
    sent: recent.reduce((n, c) => n + c.stats.sent, 0),
    sales: recent.reduce((n, c) => n + c.stats.sales, 0),
    orders: recent.reduce((n, c) => n + c.stats.orders, 0),
  };
}

const APPS: { href: string; icon: LucideIcon; title: string; description: string }[] = [
  { href: "/admin/marketing/campaigns", icon: Send, title: "Email campaigns", description: "Design and send branded emails to your subscribers" },
  { href: "/admin/marketing/automations", icon: Workflow, title: "Automations", description: "Welcome emails and abandoned checkout reminders" },
  { href: "#announcement-banner", icon: Megaphone, title: "Announcement banner", description: "A message bar above your header, with an optional countdown" },
  { href: "#popups", icon: PanelTop, title: "Promo popup", description: "A sale popup shown after a delay" },
  { href: "#promo-sms", icon: MessageSquare, title: "Promo SMS", description: "Text opted-in customers through Twilio" },
  { href: "#subscribers", icon: Mail, title: "Newsletter subscribers", description: "Sign-ups from your storefront, with CSV export" },
  { href: "/admin/marketing/reviews", icon: Star, title: "Product reviews", description: "Moderate reviews and import from Google" },
];

function AppSection({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      {children}
    </section>
  );
}

export default async function MarketingPage() {
  await requirePermission("marketing");
  const [store, summary] = await Promise.all([getStoreSettings(), marketingSummary()]);
  return (
    <AdminPage title="Marketing" subtitle="Storefront promotions, social proof and customer outreach.">
      {summary && (
        <AdminCard>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            {[
              ["Email subscribers", String(summary.subscribers)],
              ["Emails sent (last 30 days)", String(summary.sent)],
              ["Orders from those emails", String(summary.orders)],
              ["Sales from those emails", formatMoney(summary.sales, store.currencyCode)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[13px] text-muted-foreground">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </AdminCard>
      )}

      <AdminCard title="Marketing apps" padded={false}>
        <ul className="grid border-t sm:grid-cols-2">
          {APPS.map(({ href, icon: Icon, title, description }) => (
            <li key={href} className="border-b sm:odd:border-r">
              <Link
                href={href}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-[13px] text-muted-foreground">{description}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </AdminCard>

      <AppSection id="announcement-banner">
        <BannerAdmin />
      </AppSection>
      <AppSection id="popups">
        <SalePopupAdmin />
      </AppSection>
      <AppSection id="promo-sms">
        <PromoSmsAdmin />
      </AppSection>
      <AppSection id="subscribers">
        <SubscribersCard timeZone={store.timezone} />
      </AppSection>
    </AdminPage>
  );
}
