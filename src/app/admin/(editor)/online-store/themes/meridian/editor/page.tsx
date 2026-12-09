import type { Metadata } from "next";
import { requirePermission } from "@/features/staff/server/access";
import { listCollections, listProducts } from "@/features/products/server/storefront";
import { listMenus } from "@/features/navigation/server/menus";
import { listPages } from "@/features/content/server/pages";
import { getPolicies } from "@/features/settings/server/loaders";
import { POLICY_HANDLES } from "@/features/content/types";
import { isStorageConfigured } from "@/lib/storage/server";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { sectionSchemas } from "@/features/themes/sections";
import { THEME_SETTINGS_SCHEMA } from "@/features/themes/theme-settings";
import { THEME_STYLES } from "@/features/themes/theme-styles";
import { getDraftTheme, getPublishedTheme } from "@/features/themes/server/theme";
import { ThemeEditor } from "@/features/themes/components/editor/theme-editor";
import type { ThemeTemplateName } from "@/features/themes/types";

export const metadata: Metadata = {
  title: "Customize Meridian",
  robots: { index: false, follow: false },
};

export default async function ThemeEditorPage() {
  await requirePermission("online_store");
  const [published, draft, collections, { products }, menus, { pages }, policies, storageReady] = await Promise.all([
    getPublishedTheme(),
    getDraftTheme(),
    listCollections(),
    listProducts(),
    listMenus(),
    listPages(),
    getPolicies(),
    isStorageConfigured(),
  ]);
  const visiblePages = pages.filter((p) => p.published);
  const home = storeHomeHref();

  const links = [
    { label: "Home page", url: "/" },
    { label: "All products", url: "/collections/all" },
    { label: "Collections", url: "/collections" },
    { label: "Search", url: "/search" },
    ...collections.map((c) => ({ label: `Collection: ${c.title}`, url: `/collections/${c.handle}` })),
    ...products.map((p) => ({ label: `Product: ${p.title}`, url: `/products/${p.handle}` })),
    ...visiblePages.map((p) => ({ label: `Page: ${p.title}`, url: `/pages/${p.handle}` })),
    ...POLICY_HANDLES.map((h) => ({ label: `Policy: ${policies[h].title}`, url: `/policies/${h}` })),
  ];

  const previewPaths: Record<ThemeTemplateName, string> = {
    index: home,
    product: products[0] ? `/products/${products[0].handle}` : "/collections/all",
    collection: collections[0] ? `/collections/${collections[0].handle}` : "/collections/all",
    collections: "/collections",
    page: visiblePages[0] ? `/pages/${visiblePages[0].handle}` : "/policies/refund-policy",
    cart: "/cart",
    search: "/search?q=bottle",
    "404": "/pages/theme-editor-missing-page",
    password: "/password",
  };

  return (
    <ThemeEditor
      initialTheme={draft ?? published}
      publishedTheme={published}
      schemas={sectionSchemas()}
      themeSettings={THEME_SETTINGS_SCHEMA}
      styles={THEME_STYLES}
      resources={{
        collections: collections.map((c) => ({ handle: c.handle, title: c.title })),
        products: products.map((p) => ({ handle: p.handle, title: p.title })),
        menus: menus.map((m) => ({ handle: m.handle, title: m.title })),
        links,
      }}
      previewPaths={previewPaths}
      homePath={home}
      storageReady={storageReady}
    />
  );
}
