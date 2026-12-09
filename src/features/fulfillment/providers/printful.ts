import "server-only";

import type { PrintfulCredentials } from "@/features/fulfillment/server/settings";
import type { SupplierOrderStatus } from "@/features/fulfillment/types";
import { fetchJson } from "./http";
import {
  SupplierApiError,
  fromMinor,
  str,
  toMinor,
  type ConnectResult,
  type SupplierOrderLine,
  type SupplierOrderSnapshot,
  type SupplierProductDetail,
  type SupplierProductSummary,
  type SupplierRecipient,
} from "./types";

const BASE = "https://api.printful.com";

export const PRINTFUL_WEBHOOK_TYPES = [
  "package_shipped",
  "order_updated",
  "order_failed",
  "order_canceled",
  "order_put_hold",
] as const;

interface PfEnvelope<T> {
  code?: number;
  result?: T;
  paging?: { total: number; offset: number; limit: number };
  error?: { reason?: string; message?: string };
}

async function call<T>(
  credentials: PrintfulCredentials,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<{ result: T; paging?: PfEnvelope<T>["paging"] }> {
  const { status, body } = await fetchJson("Printful", `${BASE}${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${credentials.token}`,
      "Content-Type": "application/json",
      ...(credentials.storeId ? { "X-PF-Store-Id": String(credentials.storeId) } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const envelope = (body ?? {}) as PfEnvelope<T>;
  if (status >= 200 && status < 300 && (envelope.code ?? status) < 300) {
    return { result: envelope.result as T, paging: envelope.paging };
  }
  const reason = envelope.error?.message ?? (typeof envelope.result === "string" ? envelope.result : `HTTP ${status}`);
  const message =
    status === 401
      ? "Printful rejected the token. Check it hasn't expired and has the orders, sync products and webhooks scopes."
      : status === 403
        ? `Printful refused the request: ${reason}`
        : `Printful: ${reason}`;
  throw new SupplierApiError(message, status, envelope.error?.reason ?? null);
}

export async function connectPrintful(token: string): Promise<ConnectResult<PrintfulCredentials>> {
  const credentials: PrintfulCredentials = { token, storeId: null };
  const { result: stores } = await call<{ id: number; name: string; type: string }[]>(credentials, "/stores");
  if (!Array.isArray(stores) || stores.length === 0) throw new SupplierApiError("That Printful token has no store.");
  if (stores.length > 1) {
    throw new SupplierApiError(
      "That token can see several Printful stores. Create a token for just your Manual order / API store.",
    );
  }
  // Account-level tokens need the store named on store endpoints; store-level tokens ignore it.
  credentials.storeId = stores[0].id;
  try {
    await call(credentials, "/store/products?limit=1");
  } catch (err) {
    if (err instanceof SupplierApiError && (err.status === 400 || err.status === 403 || err.status === 404)) {
      throw new SupplierApiError(
        `"${stores[0].name}" isn't a Manual order / API store. In Printful, add a store of that type and create a token for it.`,
      );
    }
    throw err;
  }
  return { credentials, accountName: stores[0].name };
}

export async function registerPrintfulWebhook(credentials: PrintfulCredentials, url: string): Promise<void> {
  await call(credentials, "/webhooks", { body: { url, types: PRINTFUL_WEBHOOK_TYPES } });
}

export async function removePrintfulWebhook(credentials: PrintfulCredentials): Promise<void> {
  await call(credentials, "/webhooks", { method: "DELETE" });
}

interface PfSyncProduct {
  id: number;
  name?: string;
  thumbnail_url?: string;
  variants?: number;
  is_ignored?: boolean;
}

export async function listPrintfulProducts(
  credentials: PrintfulCredentials,
  page = 1,
): Promise<{ products: SupplierProductSummary[]; totalPages: number }> {
  const limit = 24;
  const { result, paging } = await call<PfSyncProduct[]>(
    credentials,
    `/store/products?limit=${limit}&offset=${(page - 1) * limit}`,
  );
  return {
    totalPages: paging ? Math.max(1, Math.ceil(paging.total / limit)) : 1,
    products: (result ?? [])
      .filter((p) => !p.is_ignored)
      .map((p) => ({
        id: String(p.id),
        title: p.name ?? "Untitled product",
        image: p.thumbnail_url ?? null,
        cost: null,
        currency: "USD",
        stock: null,
      })),
  };
}

interface PfSyncVariant {
  id: number;
  name?: string;
  variant_id: number;
  retail_price?: string;
  currency?: string;
  sku?: string;
  size?: string | null;
  color?: string | null;
  is_ignored?: boolean;
  availability_status?: string;
  product?: { image?: string };
  files?: { type?: string; preview_url?: string; thumbnail_url?: string }[];
}

interface PfCatalogVariant {
  variant?: { price?: string; size?: string; color?: string };
  product?: { currency?: string; description?: string };
}

function variantImage(v: PfSyncVariant): string | null {
  const preview = v.files?.find((f) => f.type === "preview")?.preview_url;
  return preview ?? v.product?.image ?? null;
}

export async function getPrintfulProduct(credentials: PrintfulCredentials, id: string): Promise<SupplierProductDetail> {
  const { result } = await call<{ sync_product: PfSyncProduct; sync_variants: PfSyncVariant[] }>(
    credentials,
    `/store/products/${encodeURIComponent(id)}`,
  );
  const variants = (result?.sync_variants ?? []).filter((v) => !v.is_ignored);
  if (!result?.sync_product || variants.length === 0) throw new SupplierApiError("That Printful product has no variants.");

  // Costs are informational (prices come from Printful's retail price), so a failed lookup just leaves cost empty.
  const catalog = new Map<number, PfCatalogVariant>();
  const catalogIds = Array.from(new Set(variants.map((v) => v.variant_id)));
  for (let i = 0; i < catalogIds.length; i += 4) {
    await Promise.all(
      catalogIds.slice(i, i + 4).map(async (catalogId) => {
        try {
          catalog.set(catalogId, (await call<PfCatalogVariant>(credentials, `/products/variant/${catalogId}`)).result);
        } catch (err) {
          console.warn("Printful catalog variant lookup failed", catalogId, err);
        }
      }),
    );
  }

  const hasColor = variants.some((v) => v.color);
  const hasSize = variants.some((v) => v.size);
  const optionNames = [...(hasColor ? ["Color"] : []), ...(hasSize ? ["Size"] : [])];
  const valuesFor = (v: PfSyncVariant) => [
    ...(hasColor ? [v.color || "Default"] : []),
    ...(hasSize ? [v.size || "One size"] : []),
  ];

  const mapped = variants.map((v) => ({
    id: String(v.id),
    optionValues: valuesFor(v),
    sku: v.sku ?? null,
    image: variantImage(v),
    cost: toMinor(catalog.get(v.variant_id)?.variant?.price),
    retailPrice: toMinor(v.retail_price),
    weightGrams: null,
    stock: null,
    available: !v.availability_status || v.availability_status === "active",
  }));
  const images = Array.from(new Set([result.sync_product.thumbnail_url, ...mapped.map((v) => v.image)].filter((s): s is string => !!s)));

  return {
    id: String(result.sync_product.id),
    title: result.sync_product.name ?? "Untitled product",
    descriptionHtml: catalog.get(variants[0].variant_id)?.product?.description?.replace(/\n/g, "<br>") ?? "",
    images,
    options: optionNames.map((name, i) => ({ name, values: Array.from(new Set(mapped.map((v) => v.optionValues[i]))) })),
    variants: mapped,
    currency: catalog.get(variants[0].variant_id)?.product?.currency ?? "USD",
  };
}

const PF_STATUS: Record<string, SupplierOrderStatus> = {
  draft: "draft",
  pending: "submitted",
  failed: "failed",
  canceled: "cancelled",
  inprocess: "in_production",
  onhold: "in_production",
  partial: "in_production",
  fulfilled: "shipped",
  archived: "shipped",
};

interface PfOrder {
  id: number;
  status?: string;
  costs?: { total?: string; currency?: string };
  shipments?: { carrier?: string; service?: string; tracking_number?: string | number; tracking_url?: string }[];
}

export function printfulSnapshot(order: PfOrder, error: string | null = null): SupplierOrderSnapshot {
  const status = PF_STATUS[order.status ?? ""] ?? "submitted";
  const shipment = order.shipments?.[order.shipments.length - 1];
  return {
    externalOrderId: String(order.id),
    externalRef: null,
    status,
    cost: toMinor(order.costs?.total),
    currency: order.costs?.currency ?? "USD",
    error: error ?? (status === "failed" ? "Printful returned the order for review. Open it in Printful to see why." : null),
    trackingCompany: str(shipment?.carrier),
    trackingNumber: str(shipment?.tracking_number),
    trackingUrl: str(shipment?.tracking_url),
  };
}

/** Creates (or, with the same external id, updates) the order and submits it, which charges the Printful card. */
export async function createPrintfulOrder(
  credentials: PrintfulCredentials,
  externalId: string,
  recipient: SupplierRecipient,
  lines: SupplierOrderLine[],
  confirm: boolean,
): Promise<SupplierOrderSnapshot> {
  const { result } = await call<PfOrder>(credentials, `/orders?confirm=${confirm}&update_existing=true`, {
    body: {
      external_id: externalId,
      recipient: {
        name: recipient.name,
        address1: recipient.address1,
        address2: recipient.address2 ?? undefined,
        city: recipient.city,
        state_code: recipient.provinceCode ?? undefined,
        country_code: recipient.countryCode,
        zip: recipient.zip ?? undefined,
        phone: recipient.phone ?? undefined,
        email: recipient.email ?? undefined,
      },
      items: lines.map((l) => ({
        sync_variant_id: Number(l.variantId),
        quantity: l.quantity,
        retail_price: fromMinor(l.unitPrice),
      })),
    },
  });
  return printfulSnapshot(result);
}

export async function getPrintfulOrder(credentials: PrintfulCredentials, id: string): Promise<SupplierOrderSnapshot> {
  const { result } = await call<PfOrder>(credentials, `/orders/${encodeURIComponent(id)}`);
  return printfulSnapshot(result);
}

/** Cancels a draft or pending order; Printful refunds any charge. */
export async function cancelPrintfulOrder(credentials: PrintfulCredentials, id: string): Promise<SupplierOrderSnapshot> {
  const { result } = await call<PfOrder>(credentials, `/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
  return printfulSnapshot(result);
}
