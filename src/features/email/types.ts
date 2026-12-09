import type { SettingValues } from "@/features/themes/types";
import type { IsoDateTime } from "@/features/shared/types";

export const EMAIL_BLOCK_TYPES = [
  "header",
  "heading",
  "text",
  "image",
  "button",
  "products",
  "discount",
  "divider",
  "spacer",
  "social",
  "cart",
  "footer",
] as const;

export type EmailBlockType = (typeof EMAIL_BLOCK_TYPES)[number];

export interface EmailBlock {
  id: string;
  type: EmailBlockType;
  settings: SettingValues;
  /** Setting ids still holding a template's placeholder copy; the review step blocks sending until they're edited. */
  placeholders?: string[];
}

/** Brand settings for the whole email; defaults come from the theme (colour scheme 1, logo). */
export interface EmailDesign {
  settings: SettingValues;
  blocks: EmailBlock[];
}

export type CampaignStatus = "draft" | "scheduled" | "sending" | "sent" | "cancelled" | "failed";

export type CampaignAudience = { kind: "all" } | { kind: "segment"; segmentId: string; segmentName: string };

export interface CampaignStats {
  recipients: number;
  sent: number;
  failed: number;
  /** From Resend's webhook, once per recipient. */
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
  unsubscribed: number;
  /** Orders whose checkout followed a click on this email within 7 days, and their total (minor units). */
  orders: number;
  sales: number;
}

export const EMPTY_STATS: CampaignStats = {
  recipients: 0,
  sent: 0,
  failed: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  bounced: 0,
  complained: 0,
  unsubscribed: 0,
  orders: 0,
  sales: 0,
};

export interface CampaignUtm {
  source: string;
  medium: string;
  campaign: string;
}

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  previewText: string;
  design: EmailDesign;
  utm: CampaignUtm;
  status: CampaignStatus;
  audience: CampaignAudience;
  scheduledAt: IsoDateTime | null;
  sentAt: IsoDateTime | null;
  stats: CampaignStats;
  chunksTotal: number;
  chunksDone: number;
  /** "queue": QStash delivers each chunk. "inline": sent from this server (≤ QSTASH_REQUIRED_ABOVE recipients, no QStash). */
  sendMode: "queue" | "inline" | null;
  /** Set on the email an automation sends; it's never sent as a campaign itself. */
  automation: "welcome" | "abandoned_checkout" | null;
  createdBy: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface EmailTemplateRecord {
  id: string;
  name: string;
  design: EmailDesign;
  createdAt: IsoDateTime;
}
