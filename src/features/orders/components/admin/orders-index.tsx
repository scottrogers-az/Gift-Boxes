"use client";

import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, ResourcePagination, type ResourceColumn } from "@/components/admin/resource-list";
import { useListParams } from "@/components/admin/use-list-params";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Order } from "@/features/orders/types";
import {
  FinancialStatusBadge,
  FulfillmentStatusBadge,
  itemCount,
  orderCustomerName,
} from "./order-badges";

const ORDER_TABS = [
  { id: "all", label: "All" },
  { id: "unfulfilled", label: "Unfulfilled" },
  { id: "unpaid", label: "Unpaid" },
  { id: "open", label: "Open" },
  { id: "archived", label: "Closed" },
];

interface OrdersIndexProps {
  orders: Order[];
  total: number;
  page: number;
  pageCount: number;
  view: string;
  timeZone: string;
}

export function OrdersIndex({ orders, total, page, pageCount, view, timeZone }: OrdersIndexProps) {
  const { search, setSearch, update, loading } = useListParams();

  const columns: ResourceColumn<Order>[] = [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <span className="font-semibold">
          {o.name}
          {o.cancelledAt && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Cancelled</span>}
        </span>
      ),
    },
    { id: "date", header: "Date", className: "whitespace-nowrap", cell: (o) => formatDateTime(o.createdAt, timeZone) },
    { id: "customer", header: "Customer", cell: (o) => orderCustomerName(o) },
    {
      id: "total",
      header: "Total",
      className: "text-right whitespace-nowrap",
      cell: (o) => formatMoney(o.totals.total, o.currencyCode),
    },
    { id: "payment", header: "Payment status", cell: (o) => <FinancialStatusBadge status={o.financialStatus} /> },
    {
      id: "fulfillment",
      header: "Fulfillment status",
      cell: (o) => <FulfillmentStatusBadge status={o.fulfillmentStatus} />,
    },
    {
      id: "items",
      header: "Items",
      className: "hidden md:table-cell whitespace-nowrap",
      cell: (o) => {
        const n = itemCount(o);
        return `${n} item${n === 1 ? "" : "s"}`;
      },
    },
    {
      id: "tags",
      header: "Tags",
      className: "hidden lg:table-cell",
      cell: (o) => (
        <span className="flex flex-wrap gap-1">
          {o.tags.map((t) => (
            <span key={t} className="rounded-md bg-neutral-200/70 px-1.5 py-0.5 text-xs dark:bg-neutral-800">
              {t}
            </span>
          ))}
        </span>
      ),
    },
  ];

  return (
    <AdminPage title="Orders" width="full">
      <ResourceList
        items={orders}
        columns={columns}
        getId={(o) => o.id}
        rowHref={(o) => `/admin/orders/${o.id}`}
        tabs={ORDER_TABS}
        activeTab={view}
        onTabChange={(id) => update({ view: id })}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search orders"
        loading={loading}
        emptyState={<EmptyState heading="No orders found" description="Try changing the filters or search term." />}
        pagination={
          pageCount > 1 ? (
            <ResourcePagination
              label={`Page ${page} of ${pageCount} · ${total} orders`}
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
