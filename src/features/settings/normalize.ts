import {
  CHECKOUT_DEFAULTS,
  NOTIFICATION_DEFAULTS,
  POLICY_DEFAULTS,
  PREFERENCES_DEFAULTS,
  SHIPPING_DEFAULTS,
  STORE_DEFAULTS,
  TAX_DEFAULTS,
} from "@/config/store-defaults";
import type { Image, MailingAddress } from "@/features/shared/types";
import type {
  CheckoutSettings,
  FieldRequirement,
  OnlineStorePreferences,
  StoreSettings,
} from "@/features/settings/types";
import type {
  ShippingRate,
  ShippingRateType,
  ShippingSettings,
  ShippingZone,
} from "@/features/shipping/types";
import type { TaxSettings } from "@/features/taxes/types";
import {
  NOTIFICATION_TEMPLATE_IDS,
  type NotificationSettings,
} from "@/features/notifications/types";
import { POLICY_HANDLES, type PolicySettings } from "@/features/content/types";

type Raw = Record<string, unknown>;

export function asRecord(value: unknown): Raw {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
}

export function str(value: unknown, fallback = "", max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : fallback;
}

export function nullableStr(value: unknown, max = 500): string | null {
  const s = str(value, "", max);
  return s ? s : null;
}

export function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function nonNegativeInt(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function nullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = nonNegativeInt(value, -1);
  return n >= 0 ? n : null;
}

export function iso(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

export function isSafeUrl(value: string): boolean {
  return /^(https?:\/\/|\/(?![/\\]))/i.test(value);
}

export function normalizeImage(value: unknown): Image | null {
  const raw = asRecord(value);
  const src = str(raw.src, "", 2000);
  if (!src || !isSafeUrl(src)) return null;
  const image: Image = { src, alt: str(raw.alt, "", 300) };
  if (typeof raw.width === "number") image.width = raw.width;
  if (typeof raw.height === "number") image.height = raw.height;
  return image;
}

const FIELD_REQUIREMENTS: readonly FieldRequirement[] = ["hidden", "optional", "required"];

function normalizeAddress(value: unknown, fallback: MailingAddress): MailingAddress {
  const raw = asRecord(value);
  const field = (key: keyof MailingAddress) =>
    key in raw ? nullableStr(raw[key], 200) : fallback[key];
  return {
    firstName: field("firstName"),
    lastName: field("lastName"),
    company: field("company"),
    address1: field("address1"),
    address2: field("address2"),
    city: field("city"),
    province: field("province"),
    provinceCode: field("provinceCode"),
    country: field("country"),
    countryCode: field("countryCode")?.toUpperCase() ?? null,
    zip: field("zip"),
    phone: field("phone"),
  };
}

export function normalizeStoreSettings(value: unknown): StoreSettings {
  const raw = asRecord(value);
  const d = STORE_DEFAULTS;
  const currency = str(raw.currencyCode, d.currencyCode, 3).toUpperCase();
  return {
    name: str(raw.name, d.name, 120) || d.name,
    contactEmail: str(raw.contactEmail, d.contactEmail, 200),
    phone: str(raw.phone, d.phone, 50),
    address: normalizeAddress(raw.address, d.address),
    currencyCode: /^[A-Z]{3}$/.test(currency) ? currency : d.currencyCode,
    timezone: str(raw.timezone, d.timezone, 80) || d.timezone,
    unitSystem: oneOf(raw.unitSystem, ["metric", "imperial"] as const, d.unitSystem),
    weightUnit: oneOf(raw.weightUnit, ["g", "kg", "lb", "oz"] as const, d.weightUnit),
    orderIdPrefix: str(raw.orderIdPrefix, d.orderIdPrefix, 20),
    orderIdSuffix: str(raw.orderIdSuffix, d.orderIdSuffix, 20),
    updatedAt: iso(raw.updatedAt),
  };
}

export function normalizeCheckoutSettings(value: unknown): CheckoutSettings {
  const raw = asRecord(value);
  const d = CHECKOUT_DEFAULTS;
  return {
    contactMethod: oneOf(raw.contactMethod, ["email", "email_or_phone"] as const, d.contactMethod),
    customerAccounts: oneOf(
      raw.customerAccounts,
      ["disabled", "optional", "required"] as const,
      d.customerAccounts,
    ),
    companyField: oneOf(raw.companyField, FIELD_REQUIREMENTS, d.companyField),
    addressLine2Field: oneOf(raw.addressLine2Field, FIELD_REQUIREMENTS, d.addressLine2Field),
    phoneField: oneOf(raw.phoneField, FIELD_REQUIREMENTS, d.phoneField),
    marketingConsentDefault: bool(raw.marketingConsentDefault, d.marketingConsentDefault),
    updatedAt: iso(raw.updatedAt),
  };
}

const RATE_TYPES: readonly ShippingRateType[] = ["flat", "price_based", "free_over"];

function slugId(value: unknown, fallback: string): string {
  const s = str(value, "", 60).replace(/[^a-zA-Z0-9_-]/g, "");
  return s || fallback;
}

function normalizeRate(value: unknown, index: number): ShippingRate | null {
  const raw = asRecord(value);
  const name = str(raw.name, "", 100);
  if (!name) return null;
  const type = oneOf(raw.type, RATE_TYPES, "flat");
  return {
    id: slugId(raw.id, `rate-${index + 1}`),
    name,
    type,
    priceMinor: type === "free_over" ? 0 : nonNegativeInt(raw.priceMinor, 0),
    minSubtotalMinor: type === "flat" ? null : nullableInt(raw.minSubtotalMinor),
    maxSubtotalMinor: type === "price_based" ? nullableInt(raw.maxSubtotalMinor) : null,
  };
}

function normalizeZone(value: unknown, index: number): ShippingZone | null {
  const raw = asRecord(value);
  const name = str(raw.name, "", 100);
  if (!name) return null;
  const countries = Array.isArray(raw.countries)
    ? Array.from(
        new Set(
          raw.countries
            .map((c) => str(c, "", 2).toUpperCase())
            .filter((c) => /^[A-Z]{2}$/.test(c) || c === "*"),
        ),
      )
    : [];
  const rates = Array.isArray(raw.rates)
    ? raw.rates.slice(0, 20).map(normalizeRate).filter((r): r is ShippingRate => r !== null)
    : [];
  return { id: slugId(raw.id, `zone-${index + 1}`), name, countries, rates };
}

export function normalizeShippingSettings(value: unknown): ShippingSettings {
  const raw = asRecord(value);
  if (!Array.isArray(raw.zones)) return { ...SHIPPING_DEFAULTS, updatedAt: iso(raw.updatedAt) };
  const zones = raw.zones
    .slice(0, 30)
    .map(normalizeZone)
    .filter((z): z is ShippingZone => z !== null);
  const seen = new Set<string>();
  for (const zone of zones) {
    while (seen.has(zone.id)) zone.id = `${zone.id}-x`;
    seen.add(zone.id);
  }
  return { zones, updatedAt: iso(raw.updatedAt) };
}

export function normalizeTaxSettings(value: unknown): TaxSettings {
  const raw = asRecord(value);
  const d = TAX_DEFAULTS;
  return {
    mode: oneOf(raw.mode, ["none", "stripe_automatic"] as const, d.mode),
    pricesIncludeTax: bool(raw.pricesIncludeTax, d.pricesIncludeTax),
    chargeTaxOnShipping: bool(raw.chargeTaxOnShipping, d.chargeTaxOnShipping),
    updatedAt: iso(raw.updatedAt),
  };
}

export function normalizeNotificationSettings(value: unknown): NotificationSettings {
  const raw = asRecord(value);
  const d = NOTIFICATION_DEFAULTS;
  const rawTemplates = asRecord(raw.templates);
  const templates = Object.fromEntries(
    NOTIFICATION_TEMPLATE_IDS.map((id) => {
      const t = asRecord(rawTemplates[id]);
      const fallback = d.templates[id];
      return [
        id,
        {
          subject: str(t.subject, fallback.subject, 300) || fallback.subject,
          body: str(t.body, fallback.body, 20000) || fallback.body,
          enabled: bool(t.enabled, fallback.enabled),
        },
      ];
    }),
  ) as NotificationSettings["templates"];
  return {
    senderName: str(raw.senderName, d.senderName, 100),
    replyTo: str(raw.replyTo, d.replyTo, 200),
    templates,
    updatedAt: iso(raw.updatedAt),
  };
}

export function normalizePolicySettings(value: unknown): PolicySettings {
  const raw = asRecord(value);
  return Object.fromEntries(
    POLICY_HANDLES.map((handle) => {
      const fallback = POLICY_DEFAULTS[handle];
      if (!(handle in raw)) return [handle, fallback];
      const p = asRecord(raw[handle]);
      return [
        handle,
        {
          handle,
          title: str(p.title, fallback.title, 200) || fallback.title,
          body: str(p.body, "", 50000),
          updatedAt: iso(p.updatedAt),
        },
      ];
    }),
  ) as PolicySettings;
}

export function normalizePreferences(value: unknown): OnlineStorePreferences {
  const raw = asRecord(value);
  const d = PREFERENCES_DEFAULTS;
  return {
    title: str(raw.title, d.title, 120),
    metaDescription: str(raw.metaDescription, d.metaDescription, 320),
    socialImage: "socialImage" in raw ? normalizeImage(raw.socialImage) : d.socialImage,
    passwordEnabled: bool(raw.passwordEnabled, d.passwordEnabled),
    passwordMessage: str(raw.passwordMessage, d.passwordMessage, 1000),
    updatedAt: iso(raw.updatedAt),
  };
}
