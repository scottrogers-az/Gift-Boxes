import "server-only";

import { createHash } from "node:crypto";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import type { MinorUnits } from "@/lib/money";
import type { MailingAddress } from "@/features/shared/types";
import { newId } from "@/features/products/handle";
import type {
  ConsentSource,
  Customer,
  CustomerAddress,
  MarketingConsent,
  MarketingConsentState,
} from "@/features/customers/types";

export const CUSTOMERS = "customers";
const LIST_LIMIT = 2000;

export function customersCol() {
  return getAdminDb().collection(CUSTOMERS);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Customers are keyed by email (Shopify's identity for guest checkouts), so upserts need no query. */
export function customerIdForEmail(email: string): string {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex").slice(0, 24);
}

const CONSENT_STATES: MarketingConsentState[] = ["subscribed", "not_subscribed", "unsubscribed", "pending"];
const CONSENT_SOURCES: ConsentSource[] = ["checkout", "form", "account", "import", "staff", "unsubscribe", "bounce", "complaint"];

function consent(value: unknown): MarketingConsent {
  const raw = (value ?? {}) as Partial<MarketingConsent>;
  return {
    state: CONSENT_STATES.includes(raw.state as MarketingConsentState) ? (raw.state as MarketingConsentState) : "not_subscribed",
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    source: CONSENT_SOURCES.includes(raw.source as ConsentSource) ? (raw.source as ConsentSource) : null,
  };
}

export interface EmailConsentInput {
  email: string;
  /** Omit to leave consent as it is (new customers start not subscribed). */
  state?: MarketingConsentState;
  source: ConsentSource;
  firstName?: string | null;
  lastName?: string | null;
  tags?: string[];
  /** Leave an existing subscribed customer's consent as is (e.g. a repeat sign-up). */
  keepIfSubscribed?: boolean;
  /** Don't resubscribe someone who unsubscribed here (imports, unverified sign-ups). */
  keepIfUnsubscribed?: boolean;
  /** Stamp a confirmation request (double opt-in); `confirmEmailConsent` honours it for 7 days. */
  confirmationRequested?: boolean;
}

export const CONFIRMATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Sets a person's email marketing consent, creating a guest customer when there's none yet
 * (newsletter sign-ups and imports become customers, as in Shopify). The keep options only skip
 * the consent change: names and tags still fill gaps, never overwriting what the customer has.
 */
export async function setEmailConsent(
  input: EmailConsentInput,
): Promise<{
  customerId: string;
  created: boolean;
  previous: MarketingConsentState | null;
  changed: boolean;
  /** Set when this call stamped a confirmation request. */
  confirmationRequestedAt: string | null;
}> {
  const id = customerIdForEmail(input.email);
  const ref = customersCol().doc(id);
  return getAdminDb().runTransaction(async (tx) => {
    const existing = customerFromDoc(await tx.get(ref));
    const now = new Date().toISOString();
    const previous = existing?.emailMarketingConsent.state ?? null;
    const keepState =
      !input.state ||
      (input.keepIfSubscribed && previous === "subscribed") ||
      (input.keepIfUnsubscribed && previous === "unsubscribed");
    const emailMarketingConsent: MarketingConsent = !keepState && input.state
      ? { state: input.state, updatedAt: now, source: input.source }
      : (existing?.emailMarketingConsent ?? { state: "not_subscribed", updatedAt: null, source: null });
    const confirmation = input.confirmationRequested
      ? { emailConfirmationRequestedAt: now }
      : !keepState && (input.state === "subscribed" || input.state === "unsubscribed")
        ? { emailConfirmationRequestedAt: null }
        : {};
    const changed = !keepState && input.state !== previous;
    if (existing) {
      const tags = input.tags?.length ? Array.from(new Set([...existing.tags, ...input.tags])).slice(0, 250) : existing.tags;
      tx.update(ref, {
        emailMarketingConsent,
        ...confirmation,
        firstName: existing.firstName ?? input.firstName ?? null,
        lastName: existing.lastName ?? input.lastName ?? null,
        tags,
        updatedAt: now,
      });
      return { customerId: id, created: false, previous, changed, confirmationRequestedAt: input.confirmationRequested ? now : null };
    }
    const customer: Omit<Customer, "id"> = {
      uid: null,
      email: normalizeEmail(input.email),
      firstName: input.firstName ?? null,
      lastName: input.lastName ?? null,
      phone: null,
      state: "guest",
      addresses: [],
      defaultAddressId: null,
      emailMarketingConsent,
      smsMarketingConsent: { state: "not_subscribed", updatedAt: null },
      tags: (input.tags ?? []).slice(0, 250),
      note: null,
      ordersCount: 0,
      amountSpent: 0,
      lastOrderId: null,
      createdAt: now,
      updatedAt: now,
    };
    tx.set(ref, { ...customer, ...confirmation });
    return { customerId: id, created: true, previous, changed: true, confirmationRequestedAt: input.confirmationRequested ? now : null };
  });
}

/**
 * The double opt-in link. Confirms only the latest request (its time is in the link) and only
 * within 7 days, so an older link, or one from before an unsubscribe, can't subscribe anyone.
 * Returns true when they're subscribed.
 */
export async function confirmEmailConsent(email: string, requestedAtMs: number): Promise<boolean> {
  const ref = customersCol().doc(customerIdForEmail(email));
  return getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const customer = customerFromDoc(snap);
    if (!customer) return false;
    if (customer.emailMarketingConsent.state === "subscribed") return true;
    const requested = Date.parse(String(snap.get("emailConfirmationRequestedAt") ?? ""));
    if (!Number.isFinite(requested) || requested !== requestedAtMs || Date.now() - requested > CONFIRMATION_TTL_MS) return false;
    const now = new Date().toISOString();
    tx.update(ref, {
      emailMarketingConsent: { state: "subscribed", updatedAt: now, source: customer.emailMarketingConsent.source ?? "form" },
      emailConfirmationRequestedAt: null,
      updatedAt: now,
    });
    return true;
  });
}

export async function getCustomerByEmail(email: string): Promise<Customer | null> {
  return customerFromDoc(await customersCol().doc(customerIdForEmail(email)).get());
}

export function customerFromDoc(snap: DocumentSnapshot): Customer | null {
  const d = snap.data();
  if (!d || typeof d.email !== "string") return null;
  const now = new Date().toISOString();
  return {
    id: snap.id,
    uid: typeof d.uid === "string" ? d.uid : null,
    email: d.email,
    firstName: d.firstName ?? null,
    lastName: d.lastName ?? null,
    phone: d.phone ?? null,
    state: d.state ?? "guest",
    addresses: Array.isArray(d.addresses) ? d.addresses : [],
    defaultAddressId: d.defaultAddressId ?? null,
    emailMarketingConsent: consent(d.emailMarketingConsent),
    smsMarketingConsent: consent(d.smsMarketingConsent),
    tags: Array.isArray(d.tags) ? d.tags : [],
    note: d.note ?? null,
    ordersCount: Number(d.ordersCount) || 0,
    amountSpent: Number(d.amountSpent) || 0,
    lastOrderId: d.lastOrderId ?? null,
    lastOrderAt: typeof d.lastOrderAt === "string" ? d.lastOrderAt : null,
    createdAt: typeof d.createdAt === "string" ? d.createdAt : now,
    updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : now,
  };
}

export async function getCustomer(id: string): Promise<Customer | null> {
  if (!/^[\w-]{1,128}$/.test(id)) return null;
  return customerFromDoc(await customersCol().doc(id).get());
}

export interface ListCustomersOptions {
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface CustomerPage {
  customers: Customer[];
  total: number;
  page: number;
  pageCount: number;
}

export function customerName(c: Pick<Customer, "firstName" | "lastName" | "email">): string {
  return [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email;
}

// Single-store volumes: newest customers are read once and filtered in memory, which
// needs no composite indexes. Move search to an index when lists outgrow LIST_LIMIT.
export async function listCustomers(options: ListCustomersOptions = {}): Promise<CustomerPage> {
  const snap = await customersCol().orderBy("createdAt", "desc").limit(LIST_LIMIT).get();
  let customers = snap.docs.map(customerFromDoc).filter((c): c is Customer => c !== null);
  const q = options.search?.trim().toLowerCase();
  if (q) {
    customers = customers.filter((c) =>
      `${customerName(c)} ${c.email} ${c.phone ?? ""} ${c.tags.join(" ")}`.toLowerCase().includes(q),
    );
  }
  const pageSize = Math.max(1, Math.min(250, options.pageSize ?? 50));
  const pageCount = Math.max(1, Math.ceil(customers.length / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), pageCount);
  return {
    customers: customers.slice((page - 1) * pageSize, page * pageSize),
    total: customers.length,
    page,
    pageCount,
  };
}

function addressKey(a: MailingAddress): string {
  return [a.address1, a.address2, a.city, a.zip, a.countryCode, a.firstName, a.lastName]
    .map((v) => (v ?? "").trim().toLowerCase())
    .join("|");
}

export interface CustomerOrderInput {
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  uid: string | null;
  address: MailingAddress | null;
  orderId: string;
  orderTotal: MinorUnits;
}

/**
 * Creates or updates the order's customer inside the caller's transaction (reads first, then
 * writes). Guests get a customer too; a signed-in buyer's uid is linked.
 */
export async function upsertCustomerForOrderInTransaction(
  tx: Transaction,
  input: CustomerOrderInput,
): Promise<{ customerId: string; created: boolean }> {
  const id = customerIdForEmail(input.email);
  const ref = customersCol().doc(id);
  const existing = customerFromDoc(await tx.get(ref));
  const now = new Date().toISOString();

  const addresses: CustomerAddress[] = [...(existing?.addresses ?? [])];
  let defaultAddressId = existing?.defaultAddressId ?? null;
  if (input.address) {
    const key = addressKey(input.address);
    if (!addresses.some((a) => addressKey(a) === key)) {
      const address = { ...input.address, id: newId() };
      addresses.push(address);
      defaultAddressId ??= address.id;
    }
  }

  const uid = existing?.uid ?? input.uid;
  // The checkout opt-in is applied afterwards by subscribeEmail (double opt-in and unsubscribe rules).
  const emailMarketingConsent: MarketingConsent = existing?.emailMarketingConsent ?? { state: "not_subscribed", updatedAt: null };

  const customer: Omit<Customer, "id"> = {
    uid,
    email: existing?.email ?? normalizeEmail(input.email),
    firstName: existing?.firstName ?? input.firstName,
    lastName: existing?.lastName ?? input.lastName,
    phone: existing?.phone ?? input.phone,
    state: uid ? "enabled" : (existing?.state ?? "guest"),
    addresses: addresses.slice(-20),
    defaultAddressId,
    emailMarketingConsent,
    smsMarketingConsent: existing?.smsMarketingConsent ?? { state: "not_subscribed", updatedAt: null },
    tags: existing?.tags ?? [],
    note: existing?.note ?? null,
    ordersCount: (existing?.ordersCount ?? 0) + 1,
    amountSpent: (existing?.amountSpent ?? 0) + input.orderTotal,
    lastOrderId: input.orderId,
    lastOrderAt: now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  tx.set(ref, customer);
  return { customerId: id, created: !existing };
}

/** Takes a voided order back out of the customer's order count and spend. Reads then writes. */
export async function reverseCustomerOrderInTransaction(
  tx: Transaction,
  customerId: string,
  orderTotal: MinorUnits,
): Promise<void> {
  const ref = customersCol().doc(customerId);
  const customer = customerFromDoc(await tx.get(ref));
  if (!customer) return;
  tx.update(ref, {
    ordersCount: Math.max(0, customer.ordersCount - 1),
    amountSpent: Math.max(0, customer.amountSpent - orderTotal),
    updatedAt: new Date().toISOString(),
  });
}

export async function updateCustomer(
  id: string,
  patch: Partial<Pick<Customer, "note" | "tags" | "emailMarketingConsent">>,
): Promise<boolean> {
  const ref = customersCol().doc(id);
  return getAdminDb().runTransaction(async (tx) => {
    if (!(await tx.get(ref)).exists) return false;
    tx.update(ref, { ...patch, updatedAt: new Date().toISOString() });
    return true;
  });
}
