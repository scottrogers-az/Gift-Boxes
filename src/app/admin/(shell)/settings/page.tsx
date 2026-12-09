import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { SETTINGS_SECTIONS } from "@/features/admin/settings-sections";
import { canAccess, requireStaff } from "@/features/staff/server/access";

export default async function SettingsPage() {
  const access = await requireStaff();
  const sections = SETTINGS_SECTIONS.filter((s) => canAccess(access, s.permission));

  return (
    <AdminPage title="Settings" width="narrow">
      <AdminCard padded={false}>
        {sections.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            You don&apos;t have access to any settings. Ask the store owner for permission.
          </p>
        ) : (
          <ul className="divide-y">
            {sections.map(({ slug, title, description, icon: Icon }) => (
              <li key={slug}>
                <Link
                  href={`/admin/settings/${slug}`}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      {description}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </AdminPage>
  );
}
