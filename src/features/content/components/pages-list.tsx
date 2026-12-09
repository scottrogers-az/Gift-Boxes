"use client";

import { useState } from "react";
import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import { AdminBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/admin/empty-state";
import type { Page } from "@/features/content/types";

const TABS = [
  { id: "all", label: "All" },
  { id: "visible", label: "Visible" },
  { id: "hidden", label: "Hidden" },
];

const COLUMNS: ResourceColumn<Page>[] = [
  {
    id: "title",
    header: "Title",
    cell: (p) => (
      <span>
        <span className="block font-medium">{p.title}</span>
        <span className="block text-xs text-muted-foreground">/pages/{p.handle}</span>
      </span>
    ),
  },
  {
    id: "visibility",
    header: "Visibility",
    cell: (p) => (p.published ? <AdminBadge tone="success">Visible</AdminBadge> : <AdminBadge>Hidden</AdminBadge>),
  },
  {
    id: "updated",
    header: "Updated",
    className: "hidden text-muted-foreground sm:table-cell",
    cell: (p) => (p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : "Sample"),
  },
];

export function PagesList({ pages }: { pages: Page[] }) {
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const items = pages.filter(
    (p) =>
      (tab === "all" || (tab === "visible") === p.published) &&
      (!q || p.title.toLowerCase().includes(q) || p.handle.includes(q)),
  );

  return (
    <ResourceList
      items={items}
      columns={COLUMNS}
      getId={(p) => p.id}
      rowHref={(p) => `/admin/content/pages/${p.id}`}
      tabs={TABS}
      activeTab={tab}
      onTabChange={setTab}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="Search pages"
      emptyState={<EmptyState heading="No pages found" description="Try a different search or filter." />}
    />
  );
}
