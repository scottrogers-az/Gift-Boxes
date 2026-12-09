export interface Address {
  line1: string;
  line2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
}

export interface UserDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  phone: string | null;
  smsOptIn: boolean;
  billingAddress: Address | null;
  shippingAddress: Address | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewSource = "customer" | "google" | "seed";
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface ReviewDoc {
  id: string;
  productId: string | null;
  authorName: string;
  authorEmail: string | null;
  rating: number;
  body: string;
  source: ReviewSource;
  status: ReviewStatus;
  featured: boolean;
  /** Written from a review request link, so the reviewer bought the product. */
  verified?: boolean;
  createdAt: Date;
  updatedAt: Date;
}
