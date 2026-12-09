import type { IsoDateTime, Seo } from "@/features/shared/types";

export interface Page {
  id: string;
  handle: string;
  title: string;
  /** Markdown. */
  body: string;
  published: boolean;
  seo: Seo;
  publishedAt: IsoDateTime | null;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
}

export const POLICY_HANDLES = [
  "refund-policy",
  "privacy-policy",
  "terms-of-service",
  "shipping-policy",
  "contact-information",
] as const;

export type PolicyHandle = (typeof POLICY_HANDLES)[number];

export interface Policy {
  handle: PolicyHandle;
  title: string;
  /** Markdown with `{{store.name}}`-style variables. */
  body: string;
  updatedAt: IsoDateTime | null;
}

export type PolicySettings = Record<PolicyHandle, Policy>;

export interface FileAsset {
  id: string;
  src: string;
  alt: string;
  filename: string;
  mimeType: string;
  size: number;
  /** Storage object path, or null for files added by URL. */
  storagePath: string | null;
  createdAt: IsoDateTime | null;
}
