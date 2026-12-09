import Link from "next/link";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { canAccess, requireStaff } from "@/features/staff/server/access";
import { getStoreName } from "@/features/settings/server/loaders";
import { getCatalogCounts, getHomeStats, getSetupGuide } from "@/features/admin/server/home";
import { SetupGuide } from "@/features/admin/components/setup-guide";
import { OrderStateBadges, orderCustomerName } from "@/features/orders/components/admin/order-badges";

async function safely<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.error("Admin home data failed to load", err);
    return null;
  }
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </>
  );
  return (
    <AdminCard className={href ? "transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900" : undefined}>
      {href ? (
        <Link href={href} className="block">
          {body}
        </Link>
      ) : (
        body
      )}
    </AdminCard>
  );
}

export default async function AdminHomePage() {
  const access = await requireStaff();
  const canOrders = canAccess(access, "orders");
  const [storeName, guide, stats, counts] = await Promise.all([
    getStoreName(),
    canAccess(access, "settings") ? safely(getSetupGuide) : null,
    canOrders ? safely(getHomeStats) : null,
    safely(getCatalogCounts),
  ]);

  return (
    <AdminPage title="Home" subtitle={`Here's what's happening with ${storeName}.`}>
      {guide && <SetupGuide guide={guide} />}

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Sales today" value={formatMoney(stats.todaySales, stats.currencyCode)} />
          <Stat label="Orders today" value={String(stats.todayOrders)} href="/admin/orders" />
          <Stat label="Sales, last 30 days" value={formatMoney(stats.sales30d, stats.currencyCode)} />
          <Stat label="Orders, last 30 days" value={String(stats.orders30d)} href="/admin/orders" />
        </div>
      )}

      {counts && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Stat
            label="Products"
            value={String(counts.products)}
            href={canAccess(access, "products") ? "/admin/products" : undefined}
          />
          <Stat
            label="Customers"
            value={String(counts.customers)}
            href={canAccess(access, "customers") ? "/admin/customers" : undefined}
          />
        </div>
      )}

      {stats && (
        <AdminCard
          title="Recent orders"
          padded={false}
          actions={
            <Link href="/admin/orders" className="text-[13px] text-sky-700 hover:underline dark:text-sky-400">
              View all
            </Link>
          }
        >
          {stats.recentOrders.length === 0 ? (
            <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
              No orders yet. Orders appear here as soon as customers check out.
            </p>
          ) : (
            <ul className="divide-y border-t">
              {stats.recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                  >
                    <span className="font-semibold">{order.name}</span>
                    <span className="text-muted-foreground">{orderCustomerName(order)}</span>
                    <OrderStateBadges order={order} />
                    <span className="ml-auto text-xs text-muted-foreground">
                      {formatDateTime(order.createdAt, stats.timeZone)}
                    </span>
                    <span className="w-24 text-right">{formatMoney(order.totals.total, order.currencyCode)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      )}
    </AdminPage>
  );
}
