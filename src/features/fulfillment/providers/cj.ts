import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { updateCjTokens, type CjCredentials } from "@/features/fulfillment/server/settings";
import type { SupplierOrderStatus } from "@/features/fulfillment/types";
import { fetchJson, sleep } from "./http";
import {
  SupplierApiError,
  str,
  toMinor,
  type ConnectResult,
  type SupplierOrderLine,
  type SupplierOrderSnapshot,
  type SupplierProductDetail,
  type SupplierProductSummary,
  type SupplierRecipient,
} from "./types";

const BASE = "https://developers.cjdropshipping.com/api2.0/v1";
const DAY_MS = 86_400_000;
// Free CJ accounts allow 1 request per second.
const MIN_GAP_MS = 1100;

let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

function throttled<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return task();
  });
  queue = run.catch(() => undefined);
  return run;
}

interface CjEnvelope<T> {
  code?: number;
  result?: boolean;
  message?: string;
  data?: T;
}

const FRIENDLY: Record<number, string> = {
  1600001: "CJ rejected the API key or token. Check the key in My CJ → Authorization → API.",
  1600003: "CJ rejected the refresh token.",
  1600014: "CJ has paused API access for this account (no orders in 30 days). Reactivate it in My CJ.",
  1600200: "CJ is rate limiting requests. Try again in a moment.",
  1600201: "The CJ API quota for today is used up. It resets at 00:00 UTC.",
  1604000: "Your CJ wallet balance is too low. Top it up in CJ and try again.",
  1607001: "CJ couldn't reach this store's webhook URL.",
};

async function call<T>(
  path: string,
  init: { method?: string; token?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {},
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const { status, body } = await throttled(() =>
    fetchJson("CJ Dropshipping", url.toString(), {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        "Content-Type": "application/json",
        ...(init.token ? { "CJ-Access-Token": init.token } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    }),
  );
  const envelope = (body ?? {}) as CjEnvelope<T>;
  if (envelope.code === 200 && envelope.result !== false) return envelope.data as T;
  const code = typeof envelope.code === "number" ? envelope.code : status;
  const message =
    FRIENDLY[code] ??
    (status === 429 ? "The CJ API limit was reached. Try again later." : `CJ: ${envelope.message ?? `HTTP ${status}`}`);
  throw new SupplierApiError(message, status, code);
}

interface CjTokenData {
  openId?: number | string;
  accessToken: string;
  accessTokenExpiryDate: string;
  refreshToken: string;
  refreshTokenExpiryDate: string;
}

function toIso(value: string): string {
  const t = Date.parse(value);
  return Number.isNaN(t) ? new Date(Date.now() + 150 * DAY_MS).toISOString() : new Date(t).toISOString();
}

function credentialsFrom(apiKey: string, data: CjTokenData, openId: string): CjCredentials {
  return {
    apiKey,
    openId,
    accessToken: data.accessToken,
    accessTokenExpiresAt: toIso(data.accessTokenExpiryDate),
    refreshToken: data.refreshToken,
    refreshTokenExpiresAt: toIso(data.refreshTokenExpiryDate),
  };
}

export async function connectCj(apiKey: string): Promise<ConnectResult<CjCredentials>> {
  const data = await call<CjTokenData>("/authentication/getAccessToken", { body: { apiKey } });
  if (!data?.accessToken || data.openId === undefined) throw new SupplierApiError("CJ didn't return an access token.");
  return { credentials: credentialsFrom(apiKey, data, String(data.openId)), accountName: "CJ Dropshipping account" };
}

/** A valid access token, refreshed (and saved) when it's within a week of expiring or was rejected. */
async function accessToken(credentials: CjCredentials, force = false): Promise<string> {
  const soon = Date.now() + 7 * DAY_MS;
  if (!force && Date.parse(credentials.accessTokenExpiresAt) > soon) return credentials.accessToken;
  let next: CjCredentials;
  try {
    if (Date.parse(credentials.refreshTokenExpiresAt) <= Date.now()) throw new Error("refresh token expired");
    const data = await call<CjTokenData>("/authentication/refreshAccessToken", {
      body: { refreshToken: credentials.refreshToken },
    });
    next = credentialsFrom(credentials.apiKey, data, credentials.openId);
  } catch {
    next = (await connectCj(credentials.apiKey)).credentials;
  }
  await updateCjTokens(next);
  Object.assign(credentials, next);
  return next.accessToken;
}

async function authed<T>(credentials: CjCredentials, path: string, init: Parameters<typeof call>[1] = {}): Promise<T> {
  try {
    return await call<T>(path, { ...init, token: await accessToken(credentials) });
  } catch (err) {
    if (!(err instanceof SupplierApiError) || err.code !== 1600001) throw err;
    return call<T>(path, { ...init, token: await accessToken(credentials, true) });
  }
}

export async function registerCjWebhook(credentials: CjCredentials, url: string): Promise<void> {
  const off = { type: "CANCEL", callbackUrls: [url] };
  const on = { type: "ENABLE", callbackUrls: [url] };
  await authed(credentials, "/webhook/set", { body: { product: off, stock: off, order: on, logistics: on } });
}

export async function unregisterCjWebhook(credentials: CjCredentials): Promise<void> {
  const off = { type: "CANCEL", callbackUrls: [] };
  await authed(credentials, "/webhook/set", { body: { product: off, stock: off, order: off, logistics: off } });
}

export function verifyCjSignature(openId: string, rawBody: string, sign: string | null): boolean {
  if (!sign) return false;
  const expected = Buffer.from(createHmac("sha256", openId).update(rawBody).digest("base64"));
  const given = Buffer.from(sign);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

interface CjListItem {
  id: string;
  nameEn?: string;
  bigImage?: string;
  sellPrice?: string;
  nowPrice?: string;
  warehouseInventoryNum?: number;
}

export async function searchCjProducts(
  credentials: CjCredentials,
  keyword: string,
  page = 1,
): Promise<{ products: SupplierProductSummary[]; totalPages: number }> {
  const data = await authed<{ totalPages?: number; content?: { productList?: CjListItem[] }[] }>(
    credentials,
    "/product/listV2",
    { query: { keyWord: keyword, page, size: 24 } },
  );
  const items = (data?.content ?? []).flatMap((c) => c.productList ?? []);
  return {
    totalPages: data?.totalPages ?? 1,
    products: items.map((p) => ({
      id: p.id,
      title: p.nameEn ?? "Untitled product",
      image: p.bigImage ?? null,
      cost: toMinor(p.nowPrice ?? p.sellPrice),
      currency: "USD",
      stock: typeof p.warehouseInventoryNum === "number" ? p.warehouseInventoryNum : null,
    })),
  };
}

interface CjVariant {
  vid: string;
  variantKey?: string;
  variantNameEn?: string;
  variantSku?: string;
  variantImage?: string;
  variantSellPrice?: number;
  variantSugSellPrice?: number;
  variantWeight?: number;
}

interface CjProduct {
  pid: string;
  productNameEn?: string;
  description?: string;
  bigImage?: string;
  productImageSet?: string[];
  productKeyEn?: string;
  variants?: CjVariant[];
}

function splitOptions(product: CjProduct): { names: string[]; values: (v: CjVariant) => string[] } {
  const names = (product.productKeyEn ?? "").split("-").map((s) => s.trim()).filter(Boolean);
  if (names.length === 0 && (product.variants?.length ?? 0) > 1) {
    return { names: ["Variant"], values: (v) => [v.variantKey || v.variantNameEn || v.variantSku || v.vid] };
  }
  return {
    names,
    values: (v) => {
      const parts = (v.variantKey ?? "").split("-").map((s) => s.trim());
      if (names.length <= 1) return names.length === 1 ? [parts.join("-") || "Default"] : [];
      // Values with their own hyphens leave extra parts; fold them into the last option.
      if (parts.length > names.length) return [...parts.slice(0, names.length - 1), parts.slice(names.length - 1).join("-")];
      return names.map((_, i) => parts[i] || "Default");
    },
  };
}

export async function getCjProduct(credentials: CjCredentials, pid: string): Promise<SupplierProductDetail> {
  const product = await authed<CjProduct>(credentials, "/product/query", { query: { pid } });
  if (!product?.pid) throw new SupplierApiError("CJ couldn't find that product.", 404);
  const stockByVid = await getCjStock(credentials, pid);
  const { names, values } = splitOptions(product);
  const variants = (product.variants ?? []).map((v) => {
    const stock = stockByVid.get(v.vid) ?? null;
    return {
      id: v.vid,
      optionValues: values(v),
      sku: v.variantSku ?? null,
      image: v.variantImage ?? null,
      cost: toMinor(v.variantSellPrice),
      retailPrice: toMinor(v.variantSugSellPrice),
      weightGrams: typeof v.variantWeight === "number" ? Math.round(v.variantWeight) : null,
      stock,
      available: stock === null || stock > 0,
    };
  });
  const options = names.map((name, i) => ({
    name,
    values: Array.from(new Set(variants.map((v) => v.optionValues[i]).filter(Boolean))),
  }));
  const images = Array.from(new Set([product.bigImage, ...(product.productImageSet ?? [])].filter((s): s is string => !!s)));
  return {
    id: product.pid,
    title: product.productNameEn ?? "Untitled product",
    descriptionHtml: product.description ?? "",
    images,
    options,
    variants,
    currency: "USD",
  };
}

/** Total stock per variant across CJ warehouses. */
export async function getCjStock(credentials: CjCredentials, pid: string): Promise<Map<string, number>> {
  const data = await authed<{ variantInventories?: { vid: string; inventory?: { totalInventory?: number }[] }[] }>(
    credentials,
    "/product/stock/getInventoryByPid",
    { query: { pid } },
  );
  const result = new Map<string, number>();
  for (const v of data?.variantInventories ?? []) {
    result.set(v.vid, (v.inventory ?? []).reduce((sum, row) => sum + (Number(row.totalInventory) || 0), 0));
  }
  return result;
}

interface CjFreightOption {
  logisticName: string;
  logisticPrice?: number;
  totalPostageFee?: number;
}

async function cheapestLogistic(credentials: CjCredentials, countryCode: string, lines: SupplierOrderLine[]): Promise<string> {
  const options = await authed<CjFreightOption[]>(credentials, "/logistic/freightCalculate", {
    body: {
      startCountryCode: "CN",
      endCountryCode: countryCode,
      products: lines.map((l) => ({ vid: l.variantId, quantity: l.quantity })),
    },
  });
  const sorted = (options ?? [])
    .filter((o) => o.logisticName)
    .sort((a, b) => (a.totalPostageFee ?? a.logisticPrice ?? Infinity) - (b.totalPostageFee ?? b.logisticPrice ?? Infinity));
  if (!sorted[0]) throw new SupplierApiError(`CJ has no shipping method to ${countryCode} for these items.`);
  return sorted[0].logisticName;
}

const CJ_STATUS: Record<string, SupplierOrderStatus> = {
  CREATED: "draft",
  IN_CART: "draft",
  UNPAID: "failed",
  UNSHIPPED: "in_production",
  PENDING: "in_production",
  PROCESSING: "in_production",
  SHIPPED: "shipped",
  DELIVERED: "shipped",
  CANCELLED: "cancelled",
};

interface CjOrderData {
  orderId?: string;
  cjOrderId?: string;
  shipmentOrderId?: string;
  orderStatus?: string;
  orderAmount?: number | string;
  trackNumber?: string;
  trackingProvider?: string;
  trackingUrl?: string;
  logisticName?: string;
}

/** A status CJ doesn't document (sandbox codes, new values) keeps `fallbackStatus` rather than guessing. */
function snapshot(
  data: CjOrderData,
  fallbackRef: string | null = null,
  fallbackStatus: SupplierOrderStatus = "submitted",
): SupplierOrderSnapshot {
  const status = CJ_STATUS[data.orderStatus ?? ""] ?? fallbackStatus;
  return {
    externalOrderId: str(data.orderId) ?? str(data.cjOrderId),
    externalRef: str(data.shipmentOrderId) ?? fallbackRef,
    status,
    cost: toMinor(data.orderAmount),
    currency: "USD",
    error: status === "failed" ? "CJ hasn't been paid for this order. Top up your CJ wallet and retry." : null,
    trackingCompany: str(data.trackingProvider) ?? str(data.logisticName),
    trackingNumber: str(data.trackNumber),
    trackingUrl: str(data.trackingUrl),
  };
}

/** Creates the CJ order, then pays it from the CJ wallet. Re-sending the same order number is rejected by CJ. */
export async function createCjOrder(
  credentials: CjCredentials,
  orderNumber: string,
  recipient: SupplierRecipient,
  lines: SupplierOrderLine[],
  sandbox: boolean,
): Promise<SupplierOrderSnapshot> {
  const logisticName = await cheapestLogistic(credentials, recipient.countryCode, lines);
  const created = await authed<CjOrderData>(credentials, "/shopping/order/createOrderV2", {
    body: {
      orderNumber,
      shippingCountryCode: recipient.countryCode,
      shippingCountry: recipient.country ?? recipient.countryCode,
      shippingProvince: recipient.province ?? recipient.provinceCode ?? "",
      shippingCity: recipient.city,
      shippingCustomerName: recipient.name,
      shippingAddress: recipient.address1,
      shippingAddress2: recipient.address2 ?? undefined,
      shippingZip: recipient.zip ?? undefined,
      shippingPhone: recipient.phone?.slice(0, 20) ?? undefined,
      email: recipient.email ?? undefined,
      logisticName,
      fromCountryCode: "CN",
      payType: 3,
      isSandbox: sandbox ? 1 : 0,
      products: lines.map((l) => ({ vid: l.variantId, quantity: l.quantity })),
    },
  });
  const result = snapshot(created);
  if (!result.externalRef) throw new SupplierApiError("CJ created the order but didn't return a shipment id to pay.");
  // Not paid yet: the caller saves these ids before paying, so a failure can't lead to a second CJ order.
  return { ...result, status: "draft", error: null };
}

/**
 * Pays a created CJ order from the CJ wallet. Never call it for sandbox orders. An order recovered
 * from CJ's order list has no shipment id, so it's paid by its CJ order id instead.
 */
export async function payCjOrder(credentials: CjCredentials, order: SupplierOrderSnapshot): Promise<SupplierOrderSnapshot> {
  if (!order.externalRef && !order.externalOrderId) throw new SupplierApiError("CJ didn't return an order to pay.");
  try {
    if (order.externalRef) {
      await authed(credentials, "/shopping/pay/payBalanceV2", { body: { shipmentOrderId: order.externalRef } });
    } else {
      // The legacy flow confirms a CREATED / IN_CART order (to UNPAID) before paying it; confirming
      // an order that's already UNPAID is rejected, which is fine to ignore.
      if (order.status === "draft") {
        await authed(credentials, "/shopping/order/confirmOrder", {
          method: "PATCH",
          body: { orderId: order.externalOrderId },
        }).catch((err) => console.warn("CJ confirmOrder before payBalance failed", err));
      }
      await authed(credentials, "/shopping/pay/payBalance", { body: { orderId: order.externalOrderId } });
    }
  } catch (err) {
    const message = err instanceof SupplierApiError ? err.message : "CJ couldn't take payment.";
    return { ...order, status: "failed", error: message };
  }
  return { ...order, status: "submitted", error: null };
}

export async function getCjOrder(
  credentials: CjCredentials,
  cjOrderId: string,
  externalRef: string | null = null,
  fallbackStatus: SupplierOrderStatus = "submitted",
): Promise<SupplierOrderSnapshot & { paid: boolean }> {
  const data = await authed<CjOrderData>(credentials, "/shopping/order/getOrderDetail", { query: { orderId: cjOrderId } });
  if (!data) throw new SupplierApiError("CJ couldn't find that order.");
  return {
    ...snapshot({ ...data, orderId: data.orderId ?? cjOrderId }, externalRef, fallbackStatus),
    paid: CJ_PAID.has(data.orderStatus ?? ""),
  };
}

// PENDING and PROCESSING are sub-states of UNSHIPPED: paid and being prepared.
const CJ_PAID = new Set(["UNSHIPPED", "PENDING", "PROCESSING", "SHIPPED", "DELIVERED"]);

interface CjListedOrder extends CjOrderData {
  orderNum?: string;
  orderNumber?: string;
}

// Unpaid states first: a lost create response leaves the order CREATED, IN_CART or UNPAID.
const LOOKUP_STATUSES = ["CREATED", "IN_CART", "UNPAID", "UNSHIPPED", "PENDING", "PROCESSING", "SHIPPED", "DELIVERED"];
const LOOKUP_PAGE = 50;
const LOOKUP_MAX_PAGES = 3;

/**
 * Finds the CJ order created for `orderNumber` (our order id) when its create response was lost:
 * CJ's order list, filtered to orders created since `since` (epoch ms), carries our number as
 * `orderNum`. Returns null when there's none, so the caller can safely create it.
 */
export async function findCjOrderByNumber(
  credentials: CjCredentials,
  orderNumber: string,
  since: number,
): Promise<(SupplierOrderSnapshot & { paid: boolean }) | null> {
  // A little ahead of now, so clock skew or CJ indexing lag can't hide an order just created.
  const createDateTo = Date.now() + 10 * 60 * 1000;
  // CJ caps the window at 90 days.
  const createDateFrom = Math.max(since, createDateTo - 89 * DAY_MS);
  for (const status of LOOKUP_STATUSES) {
    for (let pageNum = 1; pageNum <= LOOKUP_MAX_PAGES; pageNum++) {
      const data = await authed<{ list?: CjListedOrder[] } | null>(credentials, "/shopping/order/list", {
        query: { pageNum, pageSize: LOOKUP_PAGE, status, createDateFrom, createDateTo },
      });
      const list = data?.list ?? [];
      // orderNum is the documented list field; orderNumber covers CJ renaming it as elsewhere.
      const match = list.find((o) => (o.orderNum ?? o.orderNumber) === orderNumber);
      if (match) {
        return { ...snapshot(match, null, "draft"), error: null, paid: CJ_PAID.has(match.orderStatus ?? "") };
      }
      if (list.length < LOOKUP_PAGE) break;
    }
  }
  return null;
}

/** Cancels an order CJ hasn't been paid for. Paid CJ orders can't be cancelled through the API. */
export async function cancelCjOrder(credentials: CjCredentials, order: SupplierOrderSnapshot): Promise<void> {
  if (!order.externalOrderId) return;
  // CJ deletes CREATED / IN_CART orders and cancels UNPAID ones; an unpaid order we only know as
  // "draft" or "failed" could be either, so try deleting first.
  if (order.status === "draft" || order.status === "failed") {
    try {
      await authed(credentials, "/shopping/order/deleteOrder", { method: "DELETE", query: { orderId: order.externalOrderId } });
      return;
    } catch (err) {
      if (order.status === "draft") throw err;
    }
  }
  const result = await authed<{ status?: string } | null>(credentials, "/shopping/order/cancel", {
    body: { cjOrderId: order.externalOrderId, returnTo: "TRASH" },
  });
  if (result?.status === "FAILED") throw new SupplierApiError("CJ couldn't cancel this order. It may already be paid.");
  if (result?.status === "PROCESSING") {
    throw new SupplierApiError("CJ is still processing the cancellation. Check the order in CJ in a few minutes.");
  }
}
