import Link from "next/link";
import { ChevronRight, LayoutTemplate, ListTree, Settings2 } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreName } from "@/features/settings/server/loaders";
import { getPublishedTheme } from "@/features/themes/server/theme";
import { CurrentThemeCard } from "@/features/themes/components/theme-card";
import { storeHomeHref } from "@/lib/storefront/home-href";

const LINKS = [
  { href: "/admin/online-store/themes", label: "Themes", description: "Customize Meridian: sections, colours, fonts and layout", icon: LayoutTemplate },
  {
    href: "/admin/online-store/preferences",
    label: "Preferences",
    description: "Store title, meta description, social image and password protection",
    icon: Settings2,
  },
  { href: "/admin/content/menus", label: "Navigation", description: "Main menu and footer menu links", icon: ListTree },
];

export default async function OnlineStorePage() {
  await requirePermission("online_store");
  const [theme, storeName] = await Promise.all([getPublishedTheme(), getStoreName()]);
  return (
    <AdminPage title="Online Store" subtitle="Customize how your store looks and what it shows to search engines.">
      <CurrentThemeCard theme={theme} storeName={storeName} storeHref={storeHomeHref()} />
      <AdminCard padded={false}>
        <ul className="divide-y">
          {LINKS.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900">
                <span className="flex size-9 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800">
                  <Icon className="size-4" />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-[13px] text-muted-foreground">{description}</span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </AdminCard>
    </AdminPage>
  );
}
