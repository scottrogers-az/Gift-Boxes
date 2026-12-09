import type { IsoDateTime } from "@/features/shared/types";

export const NOTIFICATION_TEMPLATE_IDS = [
  "order_confirmation",
  "shipping_confirmation",
  "refund",
  "customer_welcome",
  "marketing_confirmation",
  "review_request",
  "back_in_stock",
] as const;

export type NotificationTemplateId = (typeof NOTIFICATION_TEMPLATE_IDS)[number];

export interface NotificationTemplate {
  subject: string;
  /** Markdown with `{{store.name}}`-style variables. */
  body: string;
  enabled: boolean;
}

export interface NotificationSettings {
  senderName: string;
  replyTo: string;
  templates: Record<NotificationTemplateId, NotificationTemplate>;
  updatedAt: IsoDateTime | null;
}
