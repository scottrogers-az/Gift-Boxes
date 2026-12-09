import type {
  NotificationTemplate,
  NotificationTemplateId,
} from "@/features/notifications/types";

export const NOTIFICATION_META: Record<
  NotificationTemplateId,
  { title: string; description: string; group: "Orders" | "Customers" }
> = {
  order_confirmation: {
    title: "Order confirmation",
    description: "Sent automatically to the customer after they place their order.",
    group: "Orders",
  },
  shipping_confirmation: {
    title: "Shipping confirmation",
    description: "Sent automatically when an order is marked as fulfilled with tracking.",
    group: "Orders",
  },
  refund: {
    title: "Refund notification",
    description: "Sent automatically when an order is refunded.",
    group: "Orders",
  },
  customer_welcome: {
    title: "Customer account welcome",
    description: "Sent when a customer creates an account.",
    group: "Customers",
  },
  marketing_confirmation: {
    title: "Email subscription confirmation",
    description: "Asks new subscribers to confirm their email when double opt-in is on (Settings → Marketing email), and people who unsubscribed before. Always sent when needed, even if switched off here.",
    group: "Customers",
  },
  review_request: {
    title: "Review request",
    description: "Asks customers to review what they bought, some days after their order is fulfilled. Turned on and timed in Not Plugins → Review requests; never sent to people who unsubscribed.",
    group: "Orders",
  },
  back_in_stock: {
    title: "Back in stock",
    description: "Sent to shoppers who asked to be told when a sold-out product is available again. Turned on in Not Plugins → Back in stock, which also switches it off; the toggle here is ignored.",
    group: "Customers",
  },
};

export const NOTIFICATION_VARIABLES: Record<NotificationTemplateId, string[]> = {
  order_confirmation: [
    "store.name",
    "store.email",
    "customer.first_name",
    "order.name",
    "order.total",
    "order.url",
  ],
  shipping_confirmation: [
    "store.name",
    "customer.first_name",
    "order.name",
    "fulfillment.tracking_company",
    "fulfillment.tracking_number",
    "fulfillment.tracking_url",
  ],
  refund: ["store.name", "customer.first_name", "order.name", "refund.amount"],
  customer_welcome: ["store.name", "customer.first_name", "account.url"],
  marketing_confirmation: ["store.name", "confirm.url"],
  review_request: ["store.name", "customer.first_name", "order.name", "review.url", "unsubscribe.url"],
  back_in_stock: ["store.name", "product.title", "variant.title", "product.url"],
};

export const DEFAULT_NOTIFICATION_TEMPLATES: Record<
  NotificationTemplateId,
  NotificationTemplate
> = {
  order_confirmation: {
    subject: "Order {{order.name}} confirmed",
    body: `## Thank you for your purchase!

Hi {{customer.first_name}}, we're getting your order ready to be shipped. We'll let you know when it's on its way.

**Order:** {{order.name}}

**Total:** {{order.total}}

[View your order]({{order.url}})

Questions? Reply to this email or contact us at {{store.email}}.`,
    enabled: true,
  },
  shipping_confirmation: {
    subject: "Your order {{order.name}} is on the way",
    body: `## Your order is on the way

Hi {{customer.first_name}}, good news: your order {{order.name}} has shipped.

**Carrier:** {{fulfillment.tracking_company}}

**Tracking number:** {{fulfillment.tracking_number}}

[Track your shipment]({{fulfillment.tracking_url}})`,
    enabled: true,
  },
  refund: {
    subject: "Refund for order {{order.name}}",
    body: `## Your refund has been processed

Hi {{customer.first_name}}, we've issued a refund of **{{refund.amount}}** for order {{order.name}}.

Depending on your bank, it may take up to 10 business days to appear on your statement.`,
    enabled: true,
  },
  customer_welcome: {
    subject: "Welcome to {{store.name}}",
    body: `## Welcome to {{store.name}}!

Hi {{customer.first_name}}, thanks for creating an account. Next time you shop with us, log in for faster checkout and to track your orders.

[Visit your account]({{account.url}})`,
    enabled: true,
  },
  marketing_confirmation: {
    subject: "Confirm your subscription to {{store.name}}",
    body: `## One more step

Please confirm you'd like to receive emails from {{store.name}} about new products, offers and news.

[Confirm my subscription]({{confirm.url}})

If you didn't sign up, ignore this email and you won't hear from us.`,
    enabled: true,
  },
  review_request: {
    subject: "How was your order from {{store.name}}?",
    body: `## How are you finding it?

Hi {{customer.first_name}}, thanks again for your order {{order.name}}. We'd love to hear what you think. It only takes a minute and helps other shoppers.

[Write a review]({{review.url}})

Don't want emails like this? [Unsubscribe]({{unsubscribe.url}})`,
    enabled: true,
  },
  back_in_stock: {
    subject: "{{product.title}} is back in stock",
    body: `## It's back!

Good news: **{{product.title}}** {{variant.title}} is available again at {{store.name}}. Popular items can sell out quickly, so grab yours while you can.

[Shop now]({{product.url}})

You're getting this one-off email because you asked us to let you know when it was back.`,
    enabled: true,
  },
};

export const SAMPLE_NOTIFICATION_VARIABLES: Record<string, string> = {
  "customer.first_name": "Alex",
  "order.name": "#1001",
  "order.total": "$64.00",
  "order.url": "/account/orders",
  "fulfillment.tracking_company": "USPS",
  "fulfillment.tracking_number": "9400 1000 0000 0000 0000 00",
  "fulfillment.tracking_url": "https://tools.usps.com/",
  "refund.amount": "$32.00",
  "account.url": "/account",
  "confirm.url": "/subscribe/confirm",
  "review.url": "/reviews/write",
  "unsubscribe.url": "/unsubscribe",
  "product.title": "Glass Water Bottle",
  "variant.title": "Sage / 1L",
  "product.url": "/collections/all",
};
