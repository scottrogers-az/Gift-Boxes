"use client";

import { AdminPage } from "@/components/admin/admin-page";
import { AdminBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, ResourcePagination, type ResourceColumn } from "@/components/admin/resource-list";
import { useListParams } from "@/components/admin/use-list-params";
import { ImportCustomersButton } from "@/features/customers/components/import-customers-dialog";
import { formatMoney } from "@/lib/money";
import type { Customer, MarketingConsentState } from "@/features/customers/types";
import { CONSENT_LABELS, customerDisplayName, customerLocation } from "@/features/customers/display";

const CONSENT_TONE: Record<MarketingConsentState, "success" | "neutral" | "attention"> = {
  subscribed: "success",
  pending: "attention",
  not_subscribed: "neutral",
  unsubscribed: "neutral",
};

interface CustomersIndexProps {
  customers: Customer[];
  total: number;
  page: number;
  pageCount: number;
  currencyCode: string;
}

export function CustomersIndex({ customers, total, page, pageCount, currencyCode }: CustomersIndexProps) {
  const { search, setSearch, update, loading } = useListParams();

  const columns: ResourceColumn<Customer>[] = [
    {
      id: "name",
      header: "Customer name",
      cell: (c) => (
        <span className="block">
          <span className="font-medium">{customerDisplayName(c)}</span>
          <span className="block text-xs text-muted-foreground">{c.email}</span>
        </span>
      ),
    },
    {
      id: "consent",
      header: "Email subscription",
      cell: (c) => (
        <AdminBadge tone={CONSENT_TONE[c.emailMarketingConsent.state]}>
          {CONSENT_LABELS[c.emailMarketingConsent.state]}
        </AdminBadge>
      ),
    },
    { id: "location", header: "Location", className: "hidden md:table-cell", cell: (c) => customerLocation(c) },
    {
      id: "orders",
      header: "Orders",
      className: "whitespace-nowrap",
      cell: (c) => `${c.ordersCount} order${c.ordersCount === 1 ? "" : "s"}`,
    },
    {
      id: "spent",
      header: "Amount spent",
      className: "text-right whitespace-nowrap",
      cell: (c) => formatMoney(c.amountSpent, currencyCode),
    },
  ];

  return (
    <AdminPage
      title="Customers"
      subtitle={`${total} customer${total === 1 ? "" : "s"}`}
      width="full"
      secondaryActions={<ImportCustomersButton />}
    >
      <ResourceList
        items={customers}
        columns={columns}
        getId={(c) => c.id}
        rowHref={(c) => `/admin/customers/${c.id}`}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search customers"
        loading={loading}
        emptyState={<EmptyState heading="No customers found" description="Try a different name, email or tag." />}
        pagination={
          pageCount > 1 ? (
            <ResourcePagination
              label={`Page ${page} of ${pageCount}`}
              hasPrevious={page > 1}
              hasNext={page < pageCount}
              onPrevious={() => update({ page: page - 1 })}
              onNext={() => update({ page: page + 1 })}
            />
          ) : undefined
        }
      />
    </AdminPage>
  );
}
