"use client";

import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import type { Menu } from "@/features/navigation/types";

const COLUMNS: ResourceColumn<Menu>[] = [
  {
    id: "title",
    header: "Menu",
    cell: (m) => (
      <span>
        <span className="block font-medium">{m.title}</span>
        <span className="block text-xs text-muted-foreground">{m.handle}</span>
      </span>
    ),
  },
  {
    id: "items",
    header: "Menu items",
    className: "text-muted-foreground",
    cell: (m) => m.items.map((i) => i.title).join(", ") || "No items",
  },
];

export function MenusTable({ menus }: { menus: Menu[] }) {
  return (
    <ResourceList
      items={menus}
      columns={COLUMNS}
      getId={(m) => m.handle}
      rowHref={(m) => `/admin/content/menus/${m.handle}`}
    />
  );
}
