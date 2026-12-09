/** ISO 8601 timestamp, e.g. "2026-11-22T10:00:00.000Z". */
export type IsoDateTime = string;

export interface Seo {
  title: string | null;
  description: string | null;
}

export interface Image {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface MailingAddress {
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  provinceCode: string | null;
  country: string | null;
  countryCode: string | null;
  zip: string | null;
  phone: string | null;
}
