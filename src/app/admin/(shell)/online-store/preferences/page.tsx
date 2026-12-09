import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getOnlineStorePreferences, getStoreName } from "@/features/settings/server/loaders";
import { readStorefrontPassword } from "@/features/settings/server/storefront-password";
import { isStorageConfigured } from "@/lib/storage/server";
import { PreferencesForm } from "@/features/settings/components/preferences-form";

export default async function PreferencesPage() {
  await requirePermission("online_store");
  const [prefs, password, storageReady, storeName] = await Promise.all([
    getOnlineStorePreferences(),
    readStorefrontPassword(),
    isStorageConfigured(),
    getStoreName(),
  ]);

  return (
    <AdminPage title="Preferences" backHref="/admin/online-store" backLabel="Online Store" width="narrow">
      <PreferencesForm
        storageReady={storageReady}
        storeName={storeName}
        initial={{
          title: prefs.title,
          metaDescription: prefs.metaDescription,
          socialImage: prefs.socialImage ? { src: prefs.socialImage.src, alt: prefs.socialImage.alt } : null,
          passwordEnabled: prefs.passwordEnabled,
          password,
          passwordMessage: prefs.passwordMessage,
        }}
      />
    </AdminPage>
  );
}
