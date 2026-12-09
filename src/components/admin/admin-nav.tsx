import Link from "next/link";
import {
  ADMIN_NAV,
  ADMIN_SETTINGS_NAV,
  isNavItemActive,
  isNavLinkActive,
  visibleNav,
  type AdminNavItem,
  type NavViewer,
} from "@/features/admin/nav";
import { cn } from "@/lib/utils";

interface AdminNavProps {
  viewer: NavViewer;
  pathname: string;
  onNavigate?: () => void;
}

function NavItem({
  item,
  pathname,
  onNavigate,
}: {
  item: AdminNavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const active = isNavItemActive(item, pathname);
  const exactActive = pathname === item.href;
  const Icon = item.icon;

  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={exactActive ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
          active
            ? "bg-white text-foreground shadow-xs dark:bg-neutral-800"
            : "text-neutral-700 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/5",
        )}
      >
        <Icon className="size-4 shrink-0" />
        {item.label}
      </Link>
      {active && item.children && item.children.length > 0 && (
        <ul className="mt-0.5 space-y-0.5">
          {item.children.map((child) => {
            const childActive = isNavLinkActive(child, pathname);
            return (
              <li key={child.href}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={childActive ? "page" : undefined}
                  className={cn(
                    "block rounded-lg py-1.5 pr-2.5 pl-9 text-[13px] transition-colors",
                    childActive
                      ? "font-semibold text-foreground"
                      : "text-neutral-600 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/5",
                  )}
                >
                  {child.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export function AdminNav({ viewer, pathname, onNavigate }: AdminNavProps) {
  const items = visibleNav(ADMIN_NAV, viewer);
  const [settings] = visibleNav([ADMIN_SETTINGS_NAV], viewer);

  return (
    <nav aria-label="Admin" className="flex h-full flex-col px-2 py-3">
      <ul className="flex-1 space-y-0.5 overflow-y-auto">
        {items.map((item) => (
          <NavItem
            key={item.href}
            item={item}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
      {settings && (
        <ul className="border-t border-black/5 pt-2 dark:border-white/10">
          <NavItem item={settings} pathname={pathname} onNavigate={onNavigate} />
        </ul>
      )}
    </nav>
  );
}
