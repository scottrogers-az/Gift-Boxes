import "server-only";

import { timingSafeEqual } from "node:crypto";
import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { customerIdForEmail, normalizeEmail } from "@/features/customers/server/repo";
import type { SessionUser } from "@/features/staff/server/access";
import type {
  Order,
  OrderFinancialStatus,
  OrderFulfillmentStatus,
  OrderTimelineEvent,
} from "@/features/orders/types";
import type { MarketingAttribution } from "@/features/email/attribution";

export const ORDERS = "orders";
const LIST_LIMIT = 1000;

/** Post-creation steps, each flipped in the same transaction that performs it, so webhook retries resume safely. */
export interface OrderSideEffects {
  inventory: boolean;
  customer: boolean;
  discount: boolean;
  confirmation: boolean;
  paid: boolean;
  /** Supplier order recorded (or not needed); optional because orders before dropshipping lack it. */
  supplier?: boolean;
  /** Sale credited to the marketing email it came from (or nothing to credit); optional on older orders. */
  marketing?: boolean;
}

/** Fields stored on the order document but not part of the Order shape. */
export interface OrderStorage {
  sideEffects: OrderSideEffects;
  discountIds: string[];
  inventoryRestocked: boolean;
  /** The marketing email clicked before checkout, from the checkout snapshot. */
  marketing?: MarketingAttribution | null;
  /** Side effects still to undo after a delayed payment failed; each flips false once undone. */
  paymentFailureReversals?: Pick<OrderSideEffects, "inventory" | "customer" | "discount">;
}

export function ordersCol() {
  return getAdminDb().collection(ORDERS);
}

export function orderFromDoc(snap: DocumentSnapshot): Order | null {
  const d = snap.data();
  if (!d || typeof d.name !== "string" || !Array.isArray(d.lineItems)) return null;
  const order = { ...d } as Partial<OrderStorage> & Omit<Order, "id">;
  delete order.sideEffects;
  delete order.discountIds;
  delete order.inventoryRestocked;
  delete order.paymentFailureReversals;
  return { ...order, id: snap.id };
}

export function timelineEvent(
  type: OrderTimelineEvent["type"],
  message: string,
  actor: OrderTimelineEvent["actor"] = "system",
  id?: string,
): OrderTimelineEvent {
  return { id: id ?? crypto.randomUUID(), type, message, actor, createdAt: new Date().toISOString() };
}

export async function getOrder(id: string): Promise<Order | null> {
  if (!/^[\w-]{1,128}$/.test(id)) return null;
  return orderFromDoc(await ordersCol().doc(id).get());
}

export async function findOrderByPaymentIntent(paymentIntentId: string): Promise<Order | null> {
  const snap = await ordersCol().where("stripePaymentIntentId", "==", paymentIntentId).limit(1).get();
  return snap.empty ? null : orderFromDoc(snap.docs[0]);
}

export async function findOrderByPaypalCapture(captureId: string): Promise<Order | null> {
  const snap = await ordersCol().where("paypalCaptureId", "==", captureId).limit(1).get();
  return snap.empty ? null : orderFromDoc(snap.docs[0]);
}

export type OrderListView = "all" | "unfulfilled" | "unpaid" | "open" | "archived";

export interface ListOrdersOptions {
  view?: OrderListView;
  financialStatus?: OrderFinancialStatus[];
  fulfillmentStatus?: OrderFulfillmentStatus[];
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface OrderPage {
  orders: Order[];
  total: number;
  page: number;
  pageCount: number;
}

function matchesView(order: Order, view: OrderListView): boolean {
  switch (view) {
    case "unfulfilled":
      return !order.cancelledAt && (order.fulfillmentStatus === "unfulfilled" || order.fulfillmentStatus === "partial");
    case "unpaid":
      return !order.cancelledAt && (order.financialStatus === "pending" || order.financialStatus === "authorized" || order.financialStatus === "partially_paid");
    case "open":
      return !order.cancelledAt && order.fulfillmentStatus !== "fulfilled";
    case "archived":
      return Boolean(order.cancelledAt) || order.fulfillmentStatus === "fulfilled";
    default:
      return true;
  }
}

function searchText(order: Order): string {
  const a = order.shippingAddress ?? order.billingAddress;
  return [
    order.name,
    order.email,
    order.phone,
    a?.firstName,
    a?.lastName,
    order.tags.join(" "),
    order.lineItems.map((l) => `${l.title} ${l.sku ?? ""}`).join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

// Newest orders are read once and filtered in memory, which needs no composite indexes.
// Move filters into queries (with indexes) once a store outgrows LIST_LIMIT.
export async function listOrders(options: ListOrdersOptions = {}): Promise<OrderPage> {
  const snap = await ordersCol().orderBy("createdAt", "desc").limit(LIST_LIMIT).get();
  const q = options.search?.trim().toLowerCase();
  const orders = snap.docs
    .map(orderFromDoc)
    .filter((o): o is Order => o !== null)
    .filter((o) => matchesView(o, options.view ?? "all"))
    .filter((o) => !options.financialStatus?.length || options.financialStatus.includes(o.financialStatus))
    .filter((o) => !options.fulfillmentStatus?.length || options.fulfillmentStatus.includes(o.fulfillmentStatus))
    .filter((o) => !q || searchText(o).includes(q));
  const pageSize = Math.max(1, Math.min(250, options.pageSize ?? 50));
  const pageCount = Math.max(1, Math.ceil(orders.length / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), pageCount);
  return { orders: orders.slice((page - 1) * pageSize, page * pageSize), total: orders.length, page, pageCount };
}

export async function listCustomerOrders(customerId: string): Promise<Order[]> {
  const snap = await ordersCol().where("customerId", "==", customerId).limit(LIST_LIMIT).get();
  return snap.docs
    .map(orderFromDoc)
    .filter((o): o is Order => o !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Orders a signed-in shopper may see: ones placed while signed in, plus guest orders under
 * their email once that email is verified (an unverified account could claim anyone's email).
 */
export async function listOrdersForUser(user: SessionUser): Promise<Order[]> {
  const [byUid, byEmail] = await Promise.all([
    ordersCol().where("uid", "==", user.uid).limit(LIST_LIMIT).get(),
    user.email && user.emailVerified
      ? ordersCol().where("customerId", "==", customerIdForEmail(user.email)).limit(LIST_LIMIT).get()
      : null,
  ]);
  const byId = new Map<string, Order>();
  for (const doc of [...byUid.docs, ...(byEmail?.docs ?? [])]) {
    const order = orderFromDoc(doc);
    if (order) byId.set(order.id, order);
  }
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function canUserViewOrder(order: Order, user: SessionUser | null): boolean {
  if (!user) return false;
  if (order.uid && order.uid === user.uid) return true;
  return Boolean(
    user.emailVerified && user.email && order.email && normalizeEmail(order.email) === normalizeEmail(user.email),
  );
}

export function isValidStatusToken(order: Order, key: string | null | undefined): boolean {
  if (!key || !order.statusToken) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(order.statusToken);
  return a.length === b.length && timingSafeEqual(a, b);
}
