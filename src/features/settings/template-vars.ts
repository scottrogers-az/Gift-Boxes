import type { StoreSettings } from "@/features/settings/types";

export function formatStoreAddress(store: StoreSettings): string {
  const a = store.address;
  return [a.address1, a.address2, a.city, [a.province, a.zip].filter(Boolean).join(" "), a.country]
    .filter((part) => part && part.trim())
    .join(", ");
}

/** `{{store.*}}` variables available to policies and notification templates. */
export function storeTemplateVars(store: StoreSettings): Record<string, string> {
  return {
    "store.name": store.name,
    "store.email": store.contactEmail,
    "store.phone": store.phone,
    "store.address": formatStoreAddress(store),
  };
}
