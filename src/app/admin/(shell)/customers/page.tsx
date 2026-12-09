import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { listCustomers } from "@/features/customers/server/repo";
import { CustomersIndex } from "@/features/customers/components/customers-index";
import { ImportCustomersButton } from "@/features/customers/components/import-customers-dialog";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function param(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("customers");
  const sp = await searchParams;
  const search = param(sp.q).slice(0, 200);
  const page = Math.max(1, Number.parseInt(param(sp.page), 10) || 1);
  const [result, store] = await Promise.all([listCustomers({ search, page }), getStoreSettings()]);

  if (result.total === 0 && !search) {
    return (
      <AdminPage title="Customers" secondaryActions={<ImportCustomersButton />}>
        <AdminCard padded={false}>
          <EmptyState
            heading="Everything customers-related in one place"
            description="Customers are added automatically when they check out or subscribe, or import them from Shopify by CSV. You'll see their orders, spend, addresses and marketing consent here."
          />
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <CustomersIndex
      customers={result.customers}
      total={result.total}
      page={result.page}
      pageCount={result.pageCount}
      currencyCode={store.currencyCode}
    />
  );
}
