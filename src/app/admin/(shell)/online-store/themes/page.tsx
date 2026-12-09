import { AdminPage } from "@/components/admin/admin-page";
import { AdminCard } from "@/components/admin/admin-card";
import { requirePermission } from "@/features/staff/server/access";
import { getStoreName } from "@/features/settings/server/loaders";
import { getPublishedTheme } from "@/features/themes/server/theme";
import { CurrentThemeCard } from "@/features/themes/components/theme-card";
import { storeHomeHref } from "@/lib/storefront/home-href";

export default async function ThemesPage() {
  await requirePermission("online_store");
  const [theme, storeName] = await Promise.all([getPublishedTheme(), getStoreName()]);
  return (
    <AdminPage title="Themes" backHref="/admin/online-store" backLabel="Online Store">
      <CurrentThemeCard theme={theme} storeName={storeName} storeHref={storeHomeHref()} />
      <AdminCard title="Theme library" description="Meridian is the only theme in this version. More themes can be added later.">
        <p className="text-[13px] text-muted-foreground">
          Customize sections, colours, fonts and layout from the theme editor. Changes go live when you save.
        </p>
      </AdminCard>
    </AdminPage>
  );
}
