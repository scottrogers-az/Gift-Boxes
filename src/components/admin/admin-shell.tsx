"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminTopBar } from "@/components/admin/admin-top-bar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { PermissionGrant, StaffRole } from "@/features/staff/types";

export interface AdminShellProps {
  storeName: string;
  role: StaffRole;
  permissions: PermissionGrant[];
  email: string | null;
  children: React.ReactNode;
}

export function AdminShell({
  storeName,
  role,
  permissions,
  email,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const viewer = { role, permissions };

  return (
    <div className="min-h-screen bg-neutral-100 text-foreground dark:bg-neutral-950">
      <AdminTopBar
        storeName={storeName}
        email={email}
        onMenuClick={() => setDrawerOpen(true)}
      />

      <aside className="fixed top-14 bottom-0 left-0 hidden w-60 border-r border-black/5 bg-neutral-200/60 md:block dark:border-white/10 dark:bg-neutral-900">
        <AdminNav viewer={viewer} pathname={pathname} />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="left"
          className="w-64 bg-neutral-100 p-0 dark:bg-neutral-900"
        >
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle className="truncate text-sm">{storeName}</SheetTitle>
          </SheetHeader>
          <AdminNav
            viewer={viewer}
            pathname={pathname}
            onNavigate={() => setDrawerOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <main className="pt-14 md:pl-60">
        <div className="px-4 py-6 md:px-8">{children}</div>
      </main>
    </div>
  );
}
