import "server-only";

import { getStoreSettings } from "@/features/settings/server/loaders";
import { getPaymentSettings } from "@/features/payments/server/connection";
import { getStripeKeySource } from "@/features/payments/server/stripe-client";
import { listAllProducts } from "@/features/products/server/repo";
import { featuredImage } from "@/features/products/variants";
import { listAllCollections } from "@/features/collections/server/repo";

export interface PickerItem {
  id: string;
  title: string;
  subtitle: string | null;
  image: string | null;
}

export interface DiscountEditorData {
  products: PickerItem[];
  collections: PickerItem[];
  currencyCode: string;
  stripeConnected: boolean;
}

/** Every product and collection for the product/collection pickers (discounts, quantity breaks). */
export async function loadPickerItems(): Promise<{ products: PickerItem[]; collections: PickerItem[] }> {
  const [products, collections] = await Promise.all([listAllProducts(), listAllCollections()]);
  return {
    products: products.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.status === "active" ? null : p.status,
      image: featuredImage(p)?.src ?? null,
    })),
    collections: collections.map((c) => ({ id: c.id, title: c.title, subtitle: null, image: c.image?.src ?? null })),
  };
}

export async function loadDiscountEditorData(): Promise<DiscountEditorData> {
  const [{ products, collections }, store, payments, keySource] = await Promise.all([
    loadPickerItems(),
    getStoreSettings(),
    getPaymentSettings(),
    getStripeKeySource(),
  ]);
  return {
    products,
    collections,
    currencyCode: store.currencyCode,
    stripeConnected: payments.connected || keySource === "env",
  };
}
