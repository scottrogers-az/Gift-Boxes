import Link from "next/link";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { Button } from "@/components/ui/button";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { listOrders, type OrderListView } from "@/features/orders/server/repo";
import { OrdersIndex } from "@/features/orders/components/admin/orders-index";

const VIEWS: OrderListView[] = ["all", "unfulfilled", "unpaid", "open", "archived"];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function param(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("orders");
  const sp = await searchParams;
  const view = VIEWS.find((v) => v === param(sp.view)) ?? "all";
  const search = param(sp.q).slice(0, 200);
  const page = Math.max(1, Number.parseInt(param(sp.page), 10) || 1);
  const [result, store] = await Promise.all([listOrders({ view, search, page }), getStoreSettings()]);

  if (result.total === 0 && view === "all" && !search) {
    return (
      <AdminPage title="Orders">
        <AdminCard padded={false}>
          <EmptyState
            heading="Your orders will show here"
            description="When customers buy from your store, their orders appear here so you can fulfil, refund and track them. Place a test order to see how it works."
            action={
              <Button render={<Link href="/admin/settings/payments" />} nativeButton={false}>
                Set up payments
              </Button>
            }
            secondaryAction={
              <Button variant="outline" render={<a href={storeHomeHref()} target="_blank" rel="noreferrer" />} nativeButton={false}>
                View your store
              </Button>
            }
          />
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <OrdersIndex
      orders={result.orders}
      total={result.total}
      page={result.page}
      pageCount={result.pageCount}
      view={view}
      timeZone={store.timezone}
    />
  );
}
