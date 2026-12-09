import { toMinor } from "@/lib/money";
import type { Customer } from "@/features/customers/types";

export type SegmentField =
  | "tags"
  | "orders_count"
  | "amount_spent"
  | "last_order_days"
  | "created_days"
  | "country"
  | "has_account";

export type SegmentOp = "has_any" | "has_none" | "gte" | "lte" | "within" | "not_within" | "is" | "is_not";

export interface SegmentFilter {
  field: SegmentField;
  op: SegmentOp;
  /** Comma-separated list (tags, country codes), a number, or "yes"/"no". */
  value: string;
}

export interface CustomerSegment {
  id: string;
  name: string;
  match: "all" | "any";
  filters: SegmentFilter[];
}

export const SEGMENT_FIELDS: { value: SegmentField; label: string; ops: { value: SegmentOp; label: string }[]; hint: string }[] = [
  { value: "tags", label: "Customer tags", ops: [{ value: "has_any", label: "has any of" }, { value: "has_none", label: "has none of" }], hint: "vip, wholesale" },
  { value: "orders_count", label: "Number of orders", ops: [{ value: "gte", label: "at least" }, { value: "lte", label: "at most" }], hint: "1" },
  { value: "amount_spent", label: "Amount spent", ops: [{ value: "gte", label: "at least" }, { value: "lte", label: "at most" }], hint: "100" },
  { value: "last_order_days", label: "Last order", ops: [{ value: "within", label: "in the last (days)" }, { value: "not_within", label: "not in the last (days)" }], hint: "90" },
  { value: "created_days", label: "Became a customer", ops: [{ value: "within", label: "in the last (days)" }, { value: "not_within", label: "more than (days) ago" }], hint: "30" },
  { value: "country", label: "Country (default address)", ops: [{ value: "is", label: "is one of" }, { value: "is_not", label: "is not one of" }], hint: "AU, NZ" },
  { value: "has_account", label: "Has an account", ops: [{ value: "is", label: "is" }], hint: "yes or no" },
];

export const SEGMENT_TEMPLATES: { name: string; match: "all" | "any"; filters: SegmentFilter[] }[] = [
  { name: "Subscribed, never ordered", match: "all", filters: [{ field: "orders_count", op: "lte", value: "0" }] },
  { name: "Repeat customers", match: "all", filters: [{ field: "orders_count", op: "gte", value: "2" }] },
  { name: "No order in 90 days", match: "all", filters: [{ field: "orders_count", op: "gte", value: "1" }, { field: "last_order_days", op: "not_within", value: "90" }] },
];

const DAY = 24 * 60 * 60 * 1000;

function parseYesNo(value: string): boolean | null {
  const v = value.trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(v)) return true;
  if (["no", "n", "false", "0"].includes(v)) return false;
  return null;
}

function list(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

function daysSince(iso: string | null | undefined, now: number): number | null {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? (now - t) / DAY : null;
}

/** `amount_spent` values are entered in the store currency's major units (e.g. dollars). */
function matchesFilter(c: Customer, f: SegmentFilter, now: number, currencyCode: string): boolean {
  const n = f.value.trim() === "" ? Number.NaN : Number(f.value);
  switch (f.field) {
    case "tags": {
      const wanted = list(f.value);
      const has = c.tags.some((t) => wanted.includes(t.toLowerCase()));
      return f.op === "has_none" ? !has : has;
    }
    case "orders_count":
      return Number.isFinite(n) && (f.op === "lte" ? c.ordersCount <= n : c.ordersCount >= n);
    case "amount_spent":
      return Number.isFinite(n) && (f.op === "lte" ? c.amountSpent <= toMinor(n, currencyCode) : c.amountSpent >= toMinor(n, currencyCode));
    case "last_order_days": {
      const days = daysSince(c.lastOrderAt, now);
      if (!Number.isFinite(n)) return false;
      return f.op === "not_within" ? days === null || days > n : days !== null && days <= n;
    }
    case "created_days": {
      const days = daysSince(c.createdAt, now);
      if (days === null || !Number.isFinite(n)) return false;
      return f.op === "not_within" ? days > n : days <= n;
    }
    case "country": {
      const address = c.addresses.find((a) => a.id === c.defaultAddressId) ?? c.addresses[0];
      const code = (address?.countryCode ?? "").toLowerCase();
      const hit = Boolean(code) && list(f.value).includes(code);
      return f.op === "is_not" ? !hit : hit;
    }
    case "has_account": {
      const want = parseYesNo(f.value);
      return want !== null && (c.uid !== null) === want;
    }
  }
}

export function matchesSegment(
  c: Customer,
  segment: Pick<CustomerSegment, "match" | "filters">,
  currencyCode: string,
  now = Date.now(),
): boolean {
  if (segment.filters.length === 0) return true;
  return segment.match === "any"
    ? segment.filters.some((f) => matchesFilter(c, f, now, currencyCode))
    : segment.filters.every((f) => matchesFilter(c, f, now, currencyCode));
}

export function normalizeSegment(raw: unknown, id = ""): CustomerSegment {
  const r = (raw ?? {}) as Partial<CustomerSegment>;
  const filters = (Array.isArray(r.filters) ? r.filters : [])
    .slice(0, 10)
    .map((f) => {
      const field = SEGMENT_FIELDS.find((d) => d.value === (f as SegmentFilter)?.field);
      if (!field) return null;
      const op = field.ops.find((o) => o.value === (f as SegmentFilter).op)?.value ?? field.ops[0].value;
      const value = typeof (f as SegmentFilter).value === "string" ? (f as SegmentFilter).value.slice(0, 300) : "";
      return { field: field.value, op, value };
    })
    .filter((f): f is SegmentFilter => f !== null);
  return {
    id,
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 80) : "Untitled segment",
    match: r.match === "any" ? "any" : "all",
    filters,
  };
}
