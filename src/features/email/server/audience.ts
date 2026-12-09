import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { customerFromDoc, customersCol, getCustomerByEmail, setEmailConsent } from "@/features/customers/server/repo";
import { cleanEmail } from "@/features/marketing/email-address";
import type { Customer } from "@/features/customers/types";
import { suppressionsCol } from "@/features/marketing/server/suppressions";
import { matchesSegment, normalizeSegment, type CustomerSegment } from "@/features/email/segments";
import type { CampaignAudience } from "@/features/email/types";

function segmentsCol() {
  return getAdminDb().collection("customerSegments");
}

export async function listSegments(): Promise<CustomerSegment[]> {
  const snap = await segmentsCol().orderBy("name").limit(200).get();
  return snap.docs.map((d) => normalizeSegment(d.data(), d.id));
}

export async function getSegment(id: string): Promise<CustomerSegment | null> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return null;
  const doc = await segmentsCol().doc(id).get();
  return doc.exists ? normalizeSegment(doc.data(), doc.id) : null;
}

export async function saveSegment(id: string | null, raw: unknown): Promise<CustomerSegment> {
  const ref = id && /^[A-Za-z0-9]{1,64}$/.test(id) ? segmentsCol().doc(id) : segmentsCol().doc();
  const segment = normalizeSegment(raw, ref.id);
  await ref.set({ name: segment.name, match: segment.match, filters: segment.filters, updatedAt: new Date().toISOString() });
  return segment;
}

export async function deleteSegment(id: string): Promise<void> {
  if (/^[A-Za-z0-9]{1,64}$/.test(id)) await segmentsCol().doc(id).delete();
}

/** Every customer whose email marketing consent is `subscribed`, read in pages. */
async function subscribedCustomers(): Promise<Customer[]> {
  const out: Customer[] = [];
  let last: string | null = null;
  for (;;) {
    let query = customersCol()
      .where("emailMarketingConsent.state", "==", "subscribed")
      .orderBy(FieldPath.documentId())
      .limit(1000);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    for (const doc of snap.docs) {
      const c = customerFromDoc(doc);
      if (c) out.push(c);
    }
    if (snap.size < 1000) return out;
    last = snap.docs[snap.docs.length - 1].id;
  }
}

// Bounces, spam complaints and manual blocks stop marketing email even for subscribed customers.
// Unsubscribes are covered by consent itself.
async function hardSuppressedIds(): Promise<Set<string>> {
  const snap = await suppressionsCol().where("reason", "in", ["bounced", "complained", "manual"]).select().get();
  return new Set(snap.docs.map((d) => d.id));
}

export class SegmentNotFoundError extends Error {
  constructor() {
    super("That segment no longer exists. Choose another audience.");
  }
}

export async function resolveSegment(audience: CampaignAudience | { kind: "draft"; segment: unknown }): Promise<Pick<CustomerSegment, "match" | "filters"> | null> {
  if (audience.kind === "all") return null;
  if (audience.kind === "draft") return normalizeSegment(audience.segment);
  const segment = await getSegment(audience.segmentId);
  if (!segment) throw new SegmentNotFoundError();
  return segment;
}

/**
 * Customers who ordered before `lastOrderAt` was recorded get it from their last order (and it's
 * saved back), so "last order" filters don't treat every older customer as lapsed.
 */
async function fillLastOrderAt(customers: Customer[]): Promise<void> {
  const missing = customers.filter((c) => c.ordersCount > 0 && !c.lastOrderAt && c.lastOrderId);
  for (let i = 0; i < missing.length; i += 300) {
    const group = missing.slice(i, i + 300);
    const orders = await getAdminDb().getAll(...group.map((c) => getAdminDb().collection("orders").doc(c.lastOrderId!)));
    const batch = getAdminDb().batch();
    group.forEach((c, j) => {
      const at = orders[j]?.get("createdAt");
      if (typeof at !== "string") return;
      c.lastOrderAt = at;
      batch.update(customersCol().doc(c.id), { lastOrderAt: at });
    });
    await batch.commit().catch((err) => console.warn("[email] lastOrderAt backfill failed", err));
  }
}

// Counting while someone builds a segment re-reads the list on every change; a short cache keeps
// that to one read per half minute. Sends always read fresh.
const COUNT_CACHE_MS = 30_000;
let cached: { at: number; customers: Customer[]; suppressed: Set<string> } | null = null;

async function audienceSource(fresh: boolean): Promise<{ customers: Customer[]; suppressed: Set<string> }> {
  if (!fresh && cached && Date.now() - cached.at < COUNT_CACHE_MS) return cached;
  const [customers, suppressed] = await Promise.all([subscribedCustomers(), hardSuppressedIds()]);
  cached = { at: Date.now(), customers, suppressed };
  return cached;
}

/**
 * Before email consent existed, newsletter sign-ups were stored only in `subscribers`. Those
 * people opted in through the storefront form, so the first audience build copies them onto
 * customers as subscribed (source "form"), never over an unsubscribe or a pending confirmation.
 * Idempotent; marked done in `appConfig/legacySubscribers` once it completes.
 */
async function importLegacySubscribers(): Promise<void> {
  const db = getAdminDb();
  const marker = db.collection("appConfig").doc("legacySubscribers");
  if ((await marker.get()).exists) return;
  let last: string | null = null;
  for (;;) {
    let query = db.collection("subscribers").orderBy(FieldPath.documentId()).limit(300);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    for (const doc of snap.docs) {
      const email = cleanEmail(doc.get("email"));
      if (!email) continue;
      const state = (await getCustomerByEmail(email))?.emailMarketingConsent.state ?? "not_subscribed";
      if (state !== "not_subscribed") continue;
      await setEmailConsent({ email, state: "subscribed", source: "form", keepIfUnsubscribed: true });
    }
    if (snap.size < 300) break;
    last = snap.docs[snap.docs.length - 1].id;
  }
  await marker.set({ importedAt: new Date().toISOString() });
}

/** Subscribed customers in the audience, minus hard-suppressed addresses, one per email. */
export async function buildAudience(
  audience: CampaignAudience | { kind: "draft"; segment: unknown },
  currencyCode: string,
  options: { fresh?: boolean } = {},
): Promise<Customer[]> {
  await importLegacySubscribers();
  const [segment, { customers, suppressed }] = await Promise.all([resolveSegment(audience), audienceSource(options.fresh === true)]);
  if (segment?.filters.some((f) => f.field === "last_order_days")) await fillLastOrderAt(customers);
  const now = Date.now();
  return customers.filter((c) => !suppressed.has(c.id) && (!segment || matchesSegment(c, segment, currencyCode, now)));
}
