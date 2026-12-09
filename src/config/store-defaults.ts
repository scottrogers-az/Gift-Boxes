import catalog from "@/config/sample-store/catalog.json";
import type {
  CheckoutSettings,
  OnlineStorePreferences,
  PaymentSettings,
  StoreSettings,
} from "@/features/settings/types";
import type { ShippingSettings } from "@/features/shipping/types";
import type { TaxSettings } from "@/features/taxes/types";
import type { NotificationSettings } from "@/features/notifications/types";
import type { Page, PolicySettings } from "@/features/content/types";
import { POLICY_HANDLES } from "@/features/content/types";
import type { Menu } from "@/features/navigation/types";
import { DEFAULT_NOTIFICATION_TEMPLATES } from "@/features/notifications/templates";
import { POLICY_TEMPLATES, POLICY_TITLES } from "@/features/settings/policy-templates";

// The Bottle Store sample store: what a fresh deployment shows until the owner edits it.

export const STORE_DEFAULTS: StoreSettings = {
  name: catalog.store.name,
  contactEmail: "hello@bottlestore.example",
  phone: "",
  address: {
    firstName: null,
    lastName: null,
    company: catalog.store.name,
    address1: null,
    address2: null,
    city: null,
    province: null,
    provinceCode: null,
    country: "United States",
    countryCode: "US",
    zip: null,
    phone: null,
  },
  currencyCode: "USD",
  timezone: "America/New_York",
  unitSystem: "imperial",
  weightUnit: "lb",
  orderIdPrefix: "#",
  orderIdSuffix: "",
  updatedAt: null,
};

export const CHECKOUT_DEFAULTS: CheckoutSettings = {
  contactMethod: "email",
  customerAccounts: "optional",
  companyField: "hidden",
  addressLine2Field: "optional",
  phoneField: "optional",
  marketingConsentDefault: false,
  updatedAt: null,
};

export const SHIPPING_DEFAULTS: ShippingSettings = {
  zones: [
    {
      id: "domestic",
      name: "Domestic",
      countries: ["US"],
      rates: [
        { id: "standard", name: "Standard", type: "flat", priceMinor: 595, minSubtotalMinor: null, maxSubtotalMinor: null },
        { id: "free", name: "Free shipping", type: "free_over", priceMinor: 0, minSubtotalMinor: 5000, maxSubtotalMinor: null },
      ],
    },
    {
      id: "international",
      name: "International",
      countries: ["*"],
      rates: [
        { id: "international", name: "International", type: "flat", priceMinor: 1995, minSubtotalMinor: null, maxSubtotalMinor: null },
      ],
    },
  ],
  updatedAt: null,
};

export const TAX_DEFAULTS: TaxSettings = {
  mode: "none",
  pricesIncludeTax: false,
  chargeTaxOnShipping: false,
  updatedAt: null,
};

export const NOTIFICATION_DEFAULTS: NotificationSettings = {
  senderName: catalog.store.name,
  replyTo: "",
  templates: DEFAULT_NOTIFICATION_TEMPLATES,
  updatedAt: null,
};

export const POLICY_DEFAULTS: PolicySettings = Object.fromEntries(
  POLICY_HANDLES.map((handle) => [
    handle,
    { handle, title: POLICY_TITLES[handle], body: POLICY_TEMPLATES[handle], updatedAt: null },
  ]),
) as PolicySettings;

export const PREFERENCES_DEFAULTS: OnlineStorePreferences = {
  title: catalog.store.name,
  metaDescription: catalog.store.tagline,
  socialImage: {
    src: catalog.store.socialImage.file,
    alt: catalog.store.socialImage.alt,
    width: catalog.store.socialImage.width,
    height: catalog.store.socialImage.height,
  },
  passwordEnabled: false,
  passwordMessage: "Opening soon. Be the first to know when we launch.",
  updatedAt: null,
};

export const PAYMENT_DEFAULTS: PaymentSettings = {
  connected: false,
  ready: false,
  accountId: null,
  accountName: null,
  livemode: false,
  keyLast4: null,
  webhookEndpointId: null,
  connectedAt: null,
};

function collectionLink(handle: string) {
  const collection = catalog.collections.find((c) => c.handle === handle);
  return {
    id: `collection-${handle}`,
    title: collection?.title ?? handle,
    type: "collection" as const,
    resourceId: handle,
    url: `/collections/${handle}`,
    items: [],
  };
}

export const DEFAULT_MENUS: Menu[] = [
  {
    handle: "main-menu",
    title: "Main menu",
    updatedAt: null,
    items: [
      { id: "home", title: "Home", type: "frontpage", resourceId: null, url: "/", items: [] },
      {
        id: "shop",
        title: "Shop",
        type: "catalog",
        resourceId: null,
        url: "/collections/all",
        items: catalog.collections.map((c) => collectionLink(c.handle)),
      },
      { id: "about", title: "About us", type: "page", resourceId: "about-us", url: "/pages/about-us", items: [] },
      { id: "faq", title: "FAQ", type: "page", resourceId: "faq", url: "/pages/faq", items: [] },
    ],
  },
  {
    handle: "footer",
    title: "Footer menu",
    updatedAt: null,
    items: [
      { id: "search", title: "Search", type: "search", resourceId: null, url: "/search", items: [] },
      ...POLICY_HANDLES.filter((h) => h !== "contact-information").map((handle) => ({
        id: handle,
        title: POLICY_TITLES[handle],
        type: "policy" as const,
        resourceId: handle,
        url: `/policies/${handle}`,
        items: [],
      })),
      {
        id: "contact",
        title: "Contact",
        type: "policy",
        resourceId: "contact-information",
        url: "/policies/contact-information",
        items: [],
      },
    ],
  },
];

export const DEFAULT_PAGES: Page[] = [
  {
    id: "about-us",
    handle: "about-us",
    title: "About us",
    body: `${catalog.store.name} makes insulated bottles and cups for every day: the commute, the desk, the gym and the trail.

## What we believe

Good gear should last. Every bottle is double-wall insulated stainless steel, built to keep drinks cold for 24 hours or hot for 12, and designed to be refilled thousands of times.

## Made for every day

We keep our range small on purpose, so every piece earns its place in your bag.`,
    published: true,
    seo: { title: null, description: null },
    publishedAt: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: "faq",
    handle: "faq",
    title: "FAQ",
    body: `## Are your bottles dishwasher safe?

Lids are top-rack dishwasher safe. We recommend hand-washing the bottles to keep the finish looking new.

## How long do drinks stay cold?

Up to 24 hours cold and 12 hours hot, depending on the size and how often it's opened.

## Do you ship internationally?

Yes. Rates are calculated at checkout.

## Can I return an item?

Yes, within 30 days of delivery. See our refund policy for details.`,
    published: true,
    seo: { title: null, description: null },
    publishedAt: null,
    createdAt: null,
    updatedAt: null,
  },
];
