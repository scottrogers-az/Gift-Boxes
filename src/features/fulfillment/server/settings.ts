import "server-only";

import { cache } from "react";
import type { Transaction } from "firebase-admin/firestore";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { defineSettingsDoc, revalidateStorefront } from "@/features/settings/server/settings-doc";
import { asRecord, bool, iso, nullableStr } from "@/features/settings/normalize";
import {
  isSupplierProvider,
  type FulfillmentModel,
  type FulfillmentSettings,
  type SupplierProvider,
} from "@/features/fulfillment/types";

export const FULFILLMENT_DEFAULTS: FulfillmentSettings = {
  model: "own",
  orderMode: "review",
  accountName: null,
  keyLast4: null,
  webhookReady: false,
  connectedAt: null,
};

function normalizeFulfillmentSettings(value: unknown): FulfillmentSettings {
  const raw = asRecord(value);
  return {
    model: isSupplierProvider(raw.model) ? raw.model : "own",
    orderMode: raw.orderMode === "auto" ? "auto" : "review",
    accountName: nullableStr(raw.accountName, 200),
    keyLast4: nullableStr(raw.keyLast4, 4),
    webhookReady: bool(raw.webhookReady, false),
    connectedAt: iso(raw.connectedAt),
  };
}

export const fulfillmentSettingsDoc = defineSettingsDoc(
  "fulfillment",
  FULFILLMENT_DEFAULTS,
  normalizeFulfillmentSettings,
);
export const getFulfillmentSettings = fulfillmentSettingsDoc.load;

/**
 * The model for gating writes. Unlike `getFulfillmentSettings`, a read error throws instead of
 * falling back to "own", so a Firestore hiccup can't open own-inventory actions in a supplier store.
 */
export const getFulfillmentModel = cache(readFulfillmentModel);

/** Uncached: for work that runs after a switch in the same request (e.g. in `after()`). */
export async function readFulfillmentModel(): Promise<FulfillmentModel> {
  if (!isAdminConfigured()) return "own";
  const snap = await getAdminDb().collection("settings").doc(fulfillmentSettingsDoc.docId).get();
  return snap.exists ? normalizeFulfillmentSettings(snap.data()).model : "own";
}

export interface CjCredentials {
  apiKey: string;
  /** CJ signs webhook bodies with this (HMAC-SHA256). */
  openId: string;
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export interface PrintfulCredentials {
  token: string;
  storeId: number | null;
}

export type SupplierConnection =
  | { provider: "cj"; credentials: CjCredentials; webhookSecret: string }
  | { provider: "printful"; credentials: PrintfulCredentials; webhookSecret: string };

function connectionRef() {
  return getAdminDb().collection("private").doc("supplierConnection");
}

export const readSupplierConnection = cache(async (): Promise<SupplierConnection | null> => {
  if (!isAdminConfigured()) return null;
  try {
    const data = (await connectionRef().get()).data();
    if (!data || !isSupplierProvider(data.provider) || typeof data.webhookSecret !== "string") return null;
    return data as SupplierConnection;
  } catch (err) {
    console.error("Failed to read the supplier connection", err);
    return null;
  }
});

/** The connection for `provider`, or null when the store runs another model. */
export async function readConnectionFor<P extends SupplierProvider>(
  provider: P,
): Promise<Extract<SupplierConnection, { provider: P }> | null> {
  const connection = await readSupplierConnection();
  return connection?.provider === provider ? (connection as Extract<SupplierConnection, { provider: P }>) : null;
}

/** Saves refreshed CJ tokens, unless the store has since switched to another connection. */
export async function updateCjTokens(credentials: CjCredentials): Promise<void> {
  await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(connectionRef());
    const data = snap.data();
    if (data?.provider === "cj" && data.credentials?.apiKey === credentials.apiKey) tx.update(connectionRef(), { credentials });
  });
}

function settingsRef() {
  return getAdminDb().collection("settings").doc(fulfillmentSettingsDoc.docId);
}

export class ModelChangedError extends Error {
  constructor() {
    super("The store's fulfilment model changed while saving. Reload and try again.");
    this.name = "ModelChangedError";
  }
}

/**
 * Throws ModelChangedError when the store no longer runs `expected`. Reading the settings doc inside
 * the catalogue write's transaction makes Firestore retry it if a model switch commits first.
 */
export async function assertModelInTransaction(tx: Transaction, expected: FulfillmentModel): Promise<void> {
  const snap = await tx.get(settingsRef());
  const model = snap.exists ? normalizeFulfillmentSettings(snap.data()).model : "own";
  if (model !== expected) throw new ModelChangedError();
}

/**
 * Merges `patch` into the settings and, when `connection` is given, replaces (object) or deletes (null)
 * the credentials in the same transaction. `guard` runs first and can throw to abort.
 */
export async function commitFulfillment(
  patch: Partial<FulfillmentSettings>,
  connection?: SupplierConnection | null,
  guard?: (tx: Transaction, current: FulfillmentSettings) => Promise<void>,
): Promise<FulfillmentSettings> {
  const next = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(settingsRef());
    const current = snap.exists ? normalizeFulfillmentSettings(snap.data()) : FULFILLMENT_DEFAULTS;
    await guard?.(tx, current);
    const value = normalizeFulfillmentSettings({ ...current, ...patch });
    tx.set(settingsRef(), { ...value, updatedAt: new Date().toISOString() });
    if (connection) tx.set(connectionRef(), connection);
    else if (connection === null) tx.delete(connectionRef());
    return value;
  });
  revalidateStorefront(fulfillmentSettingsDoc.tag);
  return next;
}
