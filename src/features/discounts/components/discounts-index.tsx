"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DiscountCode, DiscountStatus } from "@/features/discounts/types";
import { discountSummary } from "@/features/discounts/summary";

export interface DiscountRow extends DiscountCode {
  status: DiscountStatus;
}

const TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "scheduled", label: "Scheduled" },
  { id: "expired", label: "Expired" },
];

export function CreateDiscountMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" />}>
        Create discount
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem render={<Link href="/admin/discounts/new?type=products" />}>
          <span>
            <span className="block text-sm font-medium">Amount off products</span>
            <span className="block text-xs text-muted-foreground">Discount specific products or collections</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/admin/discounts/new?type=order" />}>
          <span>
            <span className="block text-sm font-medium">Amount off order</span>
            <span className="block text-xs text-muted-foreground">Discount the total order amount</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DiscountsIndex({ discounts, currencyCode }: { discounts: DiscountRow[]; currencyCode: string }) {
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return discounts.filter(
      (d) => (tab === "all" || d.status === tab) && (!q || `${d.code} ${d.title}`.toLowerCase().includes(q)),
    );
  }, [discounts, tab, query]);

  const columns: ResourceColumn<DiscountRow>[] = [
    {
      id: "code",
      header: "Title",
      cell: (d) => (
        <span className="block">
          <span className="font-semibold">{d.code}</span>
          <span className="block text-xs text-muted-foreground">{discountSummary(d, currencyCode)}</span>
        </span>
      ),
    },
    { id: "status", header: "Status", cell: (d) => <StatusBadge status={d.status} /> },
    {
      id: "method",
      header: "Method",
      className: "hidden md:table-cell",
      cell: () => "Code",
    },
    {
      id: "used",
      header: "Used",
      className: "text-right whitespace-nowrap",
      cell: (d) => (d.usageLimit === null ? d.usageCount : `${d.usageCount} / ${d.usageLimit}`),
    },
  ];

  return (
    <AdminPage title="Discounts" width="full" primaryAction={<CreateDiscountMenu />}>
      {discounts.length === 0 ? (
        <AdminCard padded={false}>
          <EmptyState
            heading="Manage discounts and promotions"
            description="Create discount codes for a percentage or fixed amount off orders or specific products. Codes are added to Stripe Checkout when Stripe is connected."
            action={<CreateDiscountMenu />}
          />
        </AdminCard>
      ) : (
        <ResourceList
          items={visible}
          columns={columns}
          getId={(d) => d.id}
          rowHref={(d) => `/admin/discounts/${d.id}`}
          tabs={TABS}
          activeTab={tab}
          onTabChange={setTab}
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search discounts"
          emptyState={<EmptyState heading="No discounts found" description="Try changing the filters or search term." />}
        />
      )}
    </AdminPage>
  );
}
