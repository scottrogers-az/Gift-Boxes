import { AdminCard } from "@/components/admin/admin-card";
import { formatMoney } from "@/lib/money";
import type { CampaignStats } from "@/features/email/types";

const SPAM_WARNING_RATE = 0.003;

function rate(part: number, whole: number): string {
  if (!whole) return "—";
  const r = (part / whole) * 100;
  return `${r < 10 ? r.toFixed(1) : Math.round(r)}%`;
}

/** Shopify Messaging's metrics, from sends plus Resend's webhook events. */
export function CampaignReport({ stats, currencyCode, tracking: webhook }: { stats: CampaignStats; currencyCode: string; tracking: boolean }) {
  // No delivery events at all means the webhook wasn't set up when this campaign went out.
  const tracking = webhook && stats.delivered > 0;
  const base = stats.delivered || stats.sent;
  const tiles: [string, string, string?][] = [
    ["Recipients", String(stats.recipients)],
    ["Delivery rate", tracking ? rate(stats.delivered, stats.sent) : "—", `${stats.sent} sent`],
    ["Open rate", tracking ? rate(stats.opened, base) : "—"],
    ["Click rate", tracking ? rate(stats.clicked, base) : "—"],
    ["Orders", String(stats.orders)],
    ["Sales", formatMoney(stats.sales, currencyCode)],
    ["Bounce rate", tracking ? rate(stats.bounced, stats.sent) : "—"],
    ["Unsubscribe rate", rate(stats.unsubscribed, base)],
    ["Spam rate", tracking ? rate(stats.complained, base) : "—"],
  ];
  const spamHigh = tracking && base > 0 && stats.complained / base > SPAM_WARNING_RATE;

  return (
    <AdminCard title="Performance">
      <dl className="grid grid-cols-3 gap-4 text-sm">
        {tiles.map(([label, value, hint]) => (
          <div key={label}>
            <dt className="text-[13px] text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
          </div>
        ))}
      </dl>
      {spamHigh && (
        <p className="mt-4 rounded-md bg-red-50 p-2 text-xs text-red-900 dark:bg-red-950 dark:text-red-200">
          More than 0.3% of recipients marked this email as spam. Gmail and Yahoo start filtering senders above that rate: send
          only to people who recently opted in, and make the unsubscribe link easy to find.
        </p>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        {tracking
          ? "Opens are approximate: some mail apps (like Apple Mail) load images automatically. Orders and sales count paid orders (gross, including shipping and tax; refunds aren't taken off) placed within 7 days of clicking this email, by shoppers who accepted cookies."
          : webhook
            ? "No delivery events yet. Delivery, opens and clicks appear here as Resend reports them."
            : "Add Resend's webhook (RESEND_WEBHOOK_SECRET) to see delivery, opens, clicks, bounces and spam complaints. Orders and sales are tracked either way."}
      </p>
    </AdminCard>
  );
}
