import { parseCsv, toCsv } from "@/features/products/csv";
import { cleanEmail } from "@/features/marketing/email-address";

export interface CustomerCsvRow {
  email: string;
  firstName: string | null;
  lastName: string | null;
  acceptsEmailMarketing: boolean;
  tags: string[];
}

export interface ParsedCustomerCsv {
  rows: CustomerCsvRow[];
  /** Rows skipped for a missing or invalid email. */
  invalid: number;
  /** True when the file has an "Accepts Email Marketing" column at all. */
  hasConsentColumn: boolean;
}

const YES = new Set(["yes", "true", "1", "y", "subscribed"]);

function cell(row: string[], index: number): string {
  return index >= 0 ? (row[index] ?? "").trim() : "";
}

/** Shopify's customer export (First Name, Last Name, Email, Accepts Email Marketing, Tags), or any CSV with those headers. */
export function parseShopifyCustomerCsv(text: string): ParsedCustomerCsv {
  const [header, ...body] = parseCsv(text);
  const col = (name: string) => (header ?? []).findIndex((h) => h.trim().toLowerCase() === name);
  const email = col("email");
  const first = col("first name");
  const last = col("last name");
  const consent = col("accepts email marketing") >= 0 ? col("accepts email marketing") : col("accepts marketing");
  const tags = col("tags");

  const seen = new Set<string>();
  const rows: CustomerCsvRow[] = [];
  let invalid = 0;
  for (const row of body) {
    const address = cleanEmail(cell(row, email));
    if (!address) {
      invalid++;
      continue;
    }
    if (seen.has(address)) continue;
    seen.add(address);
    rows.push({
      email: address,
      firstName: cell(row, first).slice(0, 100) || null,
      lastName: cell(row, last).slice(0, 100) || null,
      acceptsEmailMarketing: YES.has(cell(row, consent).toLowerCase()),
      tags: cell(row, tags)
        .split(",")
        .map((t) => t.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 50),
    });
  }
  return { rows, invalid, hasConsentColumn: consent >= 0 };
}

export const CUSTOMER_CSV_TEMPLATE = toCsv([
  ["First Name", "Last Name", "Email", "Accepts Email Marketing", "Tags"],
  ["Alex", "Doe", "alex@example.com", "yes", "vip, newsletter"],
]);
