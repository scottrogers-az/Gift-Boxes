export const STRIPE_WEBHOOK_PATH = "/api/webhooks/stripe";

export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "charge.refunded",
  "refund.failed",
  "charge.dispute.created",
] as const;

// Labels match the rows in Stripe's "Create restricted key" form.
export const STRIPE_REQUIRED_SCOPES = [
  { resource: "Checkout Sessions", access: "Write", optional: false },
  { resource: "Products", access: "Write", optional: false },
  { resource: "Prices", access: "Write", optional: false },
  { resource: "Coupons", access: "Write", optional: false },
  { resource: "Promotion Codes", access: "Write", optional: false },
  { resource: "Refunds", access: "Write", optional: false },
  { resource: "Webhook Endpoints", access: "Write", optional: false },
  { resource: "Charges", access: "Read", optional: false },
  { resource: "PaymentIntents", access: "Read", optional: false },
  { resource: "Accounts (Connect section)", access: "Read", optional: true },
] as const;

export const RESTRICTED_KEY_RE = /^rk_(live|test)_[A-Za-z0-9]+$/;
export const SECRET_KEY_RE = /^sk_(live|test)_[A-Za-z0-9]+$/;
export const WEBHOOK_SECRET_RE = /^whsec_[A-Za-z0-9+/=_-]+$/;
