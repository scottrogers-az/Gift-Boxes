"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ImageIcon } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminPage } from "@/components/admin/admin-page";
import { EmptyState } from "@/components/admin/empty-state";
import { ResourceList, type ResourceColumn } from "@/components/admin/resource-list";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import type { Collection } from "@/features/collections/types";

export interface CollectionRow {
  collection: Collection;
  productCount: number;
}

export function CollectionsIndex({ rows }: { rows: CollectionRow[] }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => r.collection.title.toLowerCase().includes(q)) : rows;
  }, [rows, query]);

  const columns: ResourceColumn<CollectionRow>[] = [
    {
      id: "image",
      header: <span className="sr-only">Image</span>,
      className: "w-12",
      cell: ({ collection }) => (
        <span className="relative flex size-10 items-center justify-center overflow-hidden rounded-md border bg-neutral-50 dark:bg-neutral-900">
          {collection.image ? (
            <Image {...imageProps(collection.image.src)} alt="" fill className="object-cover" sizes="40px" />
          ) : (
            <ImageIcon className="size-4 text-muted-foreground" />
          )}
        </span>
      ),
    },
    { id: "title", header: "Title", cell: ({ collection }) => <span className="font-medium">{collection.title}</span> },
    { id: "products", header: "Products", cell: ({ productCount }) => productCount },
    {
      id: "status",
      header: "Availability",
      cell: ({ collection }) =>
        collection.publishedAt ? (
          <AdminBadge tone="success">Published</AdminBadge>
        ) : (
          <AdminBadge>Hidden</AdminBadge>
        ),
    },
  ];

  const addButton = (
    <Button size="sm" render={<Link href="/admin/collections/new" />} nativeButton={false}>
      Create collection
    </Button>
  );

  return (
    <AdminPage title="Collections" width="full" primaryAction={addButton}>
      {rows.length === 0 ? (
        <AdminCard padded={false}>
          <EmptyState
            heading="Group your products into collections"
            description="Use collections to organize products by category, season or sale so customers can find them easily."
            action={addButton}
          />
        </AdminCard>
      ) : (
        <ResourceList
          items={visible}
          columns={columns}
          getId={(r) => r.collection.id}
          rowHref={(r) => `/admin/collections/${r.collection.id}`}
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search collections"
          emptyState={<EmptyState heading="No collections found" />}
        />
      )}
    </AdminPage>
  );
}
