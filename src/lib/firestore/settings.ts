import { doc, getDoc, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";

export interface SalesPopSettings {
  enabled: boolean;
  displaySeconds: number;
  delaySeconds: number;
  /** Adds five demo sales built from the store's products (for demos and testing). */
  demoSales: boolean;
}

const SALES_POP_DEFAULTS: SalesPopSettings = {
  enabled: true,
  displaySeconds: 3,
  delaySeconds: 3,
  demoSales: false,
};

export async function getSalesPopSettings(): Promise<SalesPopSettings> {
  try {
    const ref = doc(getFirebaseDb(), "settings", "salesPop");
    const snapshot = await getDoc(ref);
    if (!snapshot.exists()) return SALES_POP_DEFAULTS;
    return { ...SALES_POP_DEFAULTS, ...snapshot.data() } as SalesPopSettings;
  } catch {
    return SALES_POP_DEFAULTS;
  }
}

export async function updateSalesPopSettings(
  data: Partial<SalesPopSettings>
): Promise<void> {
  const ref = doc(getFirebaseDb(), "settings", "salesPop");
  await setDoc(ref, { ...data, updatedAt: new Date() }, { merge: true });
}

export interface BannerSettings {
  enabled: boolean;
  message: string;
  linkUrl: string;
  linkLabel: string;
  countdownEnabled: boolean;
  /** ISO 8601 timestamp, e.g. "2026-05-01T23:59:00". Empty string when unset. */
  countdownEndsAt: string;
}

const BANNER_DEFAULTS: BannerSettings = {
  enabled: true,
  message: "FREE SHIPPING ON ORDERS OVER $50",
  linkUrl: "/products",
  linkLabel: "SHOP NOW",
  countdownEnabled: false,
  countdownEndsAt: "",
};

export async function getBannerSettings(): Promise<BannerSettings> {
  try {
    const ref = doc(getFirebaseDb(), "settings", "banner");
    const snapshot = await getDoc(ref);
    if (!snapshot.exists()) return BANNER_DEFAULTS;
    return { ...BANNER_DEFAULTS, ...snapshot.data() } as BannerSettings;
  } catch {
    return BANNER_DEFAULTS;
  }
}

export async function updateBannerSettings(
  data: Partial<BannerSettings>
): Promise<void> {
  const ref = doc(getFirebaseDb(), "settings", "banner");
  await setDoc(ref, { ...data, updatedAt: new Date() }, { merge: true });
}

export interface ModalSettings {
  exitEnabled: boolean;
  /** "link": a button to exitCtaUrl. "signup": an email field that subscribes the visitor. */
  exitMode: "link" | "signup";
  /** Shown after a successful signup (optional). */
  exitDiscountCode: string;
  exitHeadline: string;
  exitMessage: string;
  exitCtaLabel: string;
  exitCtaUrl: string;
  saleEnabled: boolean;
  saleHeadline: string;
  saleMessage: string;
  saleCtaLabel: string;
  saleCtaUrl: string;
  saleDelaySeconds: number;
  saleImage: string;
}

const MODAL_DEFAULTS: ModalSettings = {
  exitEnabled: false,
  exitMode: "link",
  exitDiscountCode: "",
  exitHeadline: "Wait! Don't leave empty-handed",
  exitMessage: "Get 10% off your first order when you join our newsletter.",
  exitCtaLabel: "Claim my discount",
  exitCtaUrl: "/products",
  saleEnabled: false,
  saleHeadline: "New arrivals are here",
  saleMessage: "Up to 20% off for a limited time. Shop the collection now.",
  saleCtaLabel: "Shop the sale",
  saleCtaUrl: "/products",
  saleDelaySeconds: 10,
  saleImage: "",
};

export async function getModalSettings(): Promise<ModalSettings> {
  try {
    const ref = doc(getFirebaseDb(), "settings", "modals");
    const snapshot = await getDoc(ref);
    if (!snapshot.exists()) return MODAL_DEFAULTS;
    return { ...MODAL_DEFAULTS, ...snapshot.data() } as ModalSettings;
  } catch {
    return MODAL_DEFAULTS;
  }
}

export async function updateModalSettings(
  data: Partial<ModalSettings>,
): Promise<void> {
  const ref = doc(getFirebaseDb(), "settings", "modals");
  await setDoc(ref, { ...data, updatedAt: new Date() }, { merge: true });
}
