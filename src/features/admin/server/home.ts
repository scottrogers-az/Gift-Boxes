import "server-only";

import type { Query } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { startOfTodayIso } from "@/lib/dates";
import type { MinorUnits } from "@/lib/money";
import { STORE_DEFAULTS } from "@/config/store-defaults";
import {
  getOnlineStorePreferences,
  getShippingSettings,
  getStoreSettings,
  policySettingsDoc,
} from "@/features/settings/server/loaders";
import { getPaymentSettings } from "@/features/payments/server/connection";
import { themeDocRef } from "@/features/themes/server/theme";
import { productsCol } from "@/features/products/server/repo";
import { customersCol } from "@/features/customers/server/repo";
import { orderFromDoc, ordersCol } from "@/features/orders/server/repo";
import type { Order } from "@/features/orders/types";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { getFulfillmentModel } from "@/features/fulfillment/server/settings";
import { isSupplierProvider } from "@/features/fulfillment/types";
import { QSTASH_NUDGE_AT, QSTASH_REQUIRED_ABOVE } from "@/features/email/limits";

export interface SetupTask {
  id: string;
  title: string;
  description: string;
  cta: string;
  href: string;
  done: boolean;
}

export interface SetupGuide {
  tasks: SetupTask[];
  completed: number;
  dismissed: boolean;
}

export function setupGuideRef() {
  return getAdminDb().collection("appConfig").doc("setupGuide");
}

async function exists(query: Query): Promise<boolean> {
  return !(await query.limit(1).select().get()).empty;
}

/** Each task is checked against real store data, so progress can't drift from the store. */
export async function getSetupGuide(): Promise<SetupGuide> {
  const [store, payments, shipping, policies, prefs, hasProduct, themeSaved, hasOrder, guideSnap, subscribers, model, qstashVerified] = await Promise.all([
    getStoreSettings(),
    getPaymentSettings(),
    getShippingSettings(),
    policySettingsDoc.load(),
    getOnlineStorePreferences(),
    exists(productsCol()),
    themeDocRef().get().then((s) => s.exists),
    exists(ordersCol()),
    setupGuideRef().get(),
    customersCol()
      .where("emailMarketingConsent.state", "==", "subscribed")
      .count()
      .get()
      .then((s) => s.data().count)
      .catch(() => 0),
    getFulfillmentModel().catch(() => "own" as const),
    isQStashVerified(),
  ]);
  const reviewedPolicies = Object.values(policies.policies).filter((p) => p.updatedAt && p.body.trim()).length;
  const contactEmailSet = Boolean(store.contactEmail.trim()) && store.contactEmail !== STORE_DEFAULTS.contactEmail;

  const tasks: SetupTask[] = [
    {
      id: "name",
      title: "Name your store",
      description: "Your store name and contact email appear on your storefront, emails and receipts.",
      cta: "Edit store details",
      href: "/admin/settings/general",
      done: store.name !== STORE_DEFAULTS.name || contactEmailSet,
    },
    {
      id: "product",
      title: "Add your first product",
      description: "Write a description, add photos and set pricing, or start from the sample Bottle Store catalogue.",
      cta: "Add product",
      href: "/admin/products/new",
      done: hasProduct,
    },
    {
      id: "theme",
      title: "Customize your online store",
      description: "Add your logo, colours and fonts, and arrange the sections on your homepage.",
      cta: "Customize theme",
      href: "/admin/online-store/themes",
      done: themeSaved,
    },
    {
      id: "payments",
      title: "Set up payments",
      description: "Connect your Stripe account with a restricted key so customers can pay at checkout.",
      cta: "Set up payments",
      href: "/admin/settings/payments",
      done: payments.connected && payments.ready,
    },
    {
      id: "shipping",
      title: "Review your shipping rates",
      description: "Check the zones you ship to and the rates customers pay at checkout.",
      cta: "Review shipping",
      href: "/admin/settings/shipping",
      done: shipping.updatedAt !== null,
    },
    {
      id: "policies",
      title: "Add store policies",
      description: "Review the starter refund, privacy, terms and shipping policies so they match how you run your store.",
      cta: "Review policies",
      href: "/admin/settings/policies",
      done: reviewedPolicies >= 2,
    },
    {
      id: "test-order",
      title: "Place a test order",
      description: "Buy something with a Stripe test card to see checkout, order emails and fulfilment end to end.",
      cta: "View your orders",
      href: "/admin/orders",
      done: hasOrder,
    },
    {
      id: "launch",
      title: "Remove your store password",
      description: "Your store is ready? Turn off password protection so anyone can visit and buy.",
      cta: "Open preferences",
      href: "/admin/online-store/preferences",
      done: !prefs.passwordEnabled,
    },
  ];

  // Shown only once it matters: a growing email list, or a supplier store's daily sync.
  if (subscribers >= QSTASH_NUDGE_AT || isSupplierProvider(model) || qstashVerified) {
    tasks.splice(tasks.length - 1, 0, {
      id: "background-jobs",
      title: "Set up background jobs",
      description: isSupplierProvider(model)
        ? "Connect QStash so supplier stock, costs and missed tracking sync every day, and so you can schedule email campaigns."
        : subscribers >= QSTASH_NUDGE_AT
          ? `You have ${subscribers} email subscribers. Connect QStash to schedule campaigns and send to more than ${QSTASH_REQUIRED_ABOVE} people.`
          : `QStash schedules email campaigns and sends to more than ${QSTASH_REQUIRED_ABOVE} people.`,
      cta: "Set up QStash",
      href: "/admin/settings/background-jobs",
      done: qstashVerified,
    });
  }

  return {
    tasks,
    completed: tasks.filter((t) => t.done).length,
    dismissed: guideSnap.get("dismissed") === true,
  };
}

export interface HomeStats {
  todaySales: MinorUnits;
  todayOrders: number;
  sales30d: MinorUnits;
  orders30d: number;
  recentOrders: Order[];
  currencyCode: string;
  timeZone: string;
}

function netSales(orders: Order[]): MinorUnits {
  return orders
    .filter((o) => o.financialStatus !== "voided" && o.financialStatus !== "pending")
    .reduce((sum, o) => sum + o.totals.total - o.totals.refunded, 0);
}

export async function getHomeStats(): Promise<HomeStats> {
  const store = await getStoreSettings();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const today = startOfTodayIso(store.timezone);
  const snap = await ordersCol().where("createdAt", ">=", since).orderBy("createdAt", "desc").limit(1000).get();
  const orders = snap.docs.map(orderFromDoc).filter((o): o is Order => o !== null);
  const recentOrders = orders.length
    ? orders.slice(0, 5)
    : (await ordersCol().orderBy("createdAt", "desc").limit(5).get()).docs
        .map(orderFromDoc)
        .filter((o): o is Order => o !== null);
  const todays = orders.filter((o) => o.createdAt >= today);
  return {
    todaySales: netSales(todays),
    todayOrders: todays.length,
    sales30d: netSales(orders),
    orders30d: orders.length,
    recentOrders,
    currencyCode: store.currencyCode,
    timeZone: store.timezone,
  };
}

export async function getCatalogCounts(): Promise<{ products: number; customers: number }> {
  const [products, customers] = await Promise.all([productsCol().count().get(), customersCol().count().get()]);
  return { products: products.data().count, customers: customers.data().count };
}
