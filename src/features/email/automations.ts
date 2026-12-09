import { newBlock } from "@/features/email/blocks";
import type { EmailDesign } from "@/features/email/types";

export const AUTOMATION_TYPES = ["welcome", "abandoned_checkout"] as const;
export type AutomationType = (typeof AUTOMATION_TYPES)[number];

export interface AutomationSettings {
  enabled: boolean;
  /** Minutes after the trigger. */
  delayMinutes: number;
  /** Abandoned checkout only: "subscribed" (default) or anyone who gave an email. */
  sendTo: "subscribed" | "all";
}

export interface AutomationMeta {
  type: AutomationType;
  title: string;
  description: string;
  trigger: string;
  delays: { value: number; label: string }[];
  defaults: AutomationSettings;
  subject: string;
  /** Delayed sends need QStash; welcome emails with no delay can go out without it. */
  needsQStash: (settings: AutomationSettings) => boolean;
  design: () => EmailDesign;
}

const footer = (blocks: EmailDesign["blocks"]): EmailDesign => ({ settings: {}, blocks: [...blocks, newBlock("footer")] });

export const AUTOMATIONS: Record<AutomationType, AutomationMeta> = {
  welcome: {
    type: "welcome",
    title: "Welcome new subscribers",
    description: "Thank people for subscribing, with a discount to encourage a first order.",
    trigger: "Someone subscribes through a sign-up form, the exit popup, their account or signup (after confirming, with double opt-in). Once per person.",
    delays: [
      { value: 0, label: "Straight away" },
      { value: 15, label: "After 15 minutes" },
      { value: 60, label: "After 1 hour" },
    ],
    defaults: { enabled: false, delayMinutes: 0, sendTo: "subscribed" },
    subject: "Welcome to {{shop_name}}",
    needsQStash: (s) => s.delayMinutes > 0,
    design: () =>
      footer([
        newBlock("header"),
        newBlock("heading", { text: "Welcome, {{first_name | friend}}" }),
        newBlock("text", { text: "Thanks for subscribing. You'll be the first to hear about new arrivals and offers. Here's a little something for your first order.", align: "center" }),
        newBlock("discount", { code: "", title: "Your welcome code" }),
        newBlock("products", { source: "best_sellers", count: 2 }),
        newBlock("button", { label: "Start shopping", link: "/collections/all" }),
      ]),
  },
  abandoned_checkout: {
    type: "abandoned_checkout",
    title: "Recover abandoned checkouts",
    description: "Remind shoppers who started checkout but didn't pay, with a link back to their cart.",
    trigger: "A signed-in shopper's Stripe checkout expires unpaid (Stripe doesn't share guests' emails). At most once per checkout and once per person every 7 days; skipped if they've ordered since or started a newer checkout.",
    delays: [
      { value: 60, label: "After 1 hour" },
      { value: 360, label: "After 6 hours" },
      { value: 600, label: "After 10 hours (recommended)" },
      { value: 1440, label: "After 24 hours" },
    ],
    defaults: { enabled: false, delayMinutes: 600, sendTo: "subscribed" },
    subject: "You left something in your cart",
    needsQStash: () => true,
    design: () =>
      footer([
        newBlock("header"),
        newBlock("heading", { text: "You left something behind" }),
        newBlock("text", { text: "Hi {{first_name | there}}, your cart is saved. Pick up where you left off before these items sell out.", align: "center" }),
        newBlock("cart"),
      ]),
  },
};

export function isAutomationType(value: unknown): value is AutomationType {
  return AUTOMATION_TYPES.includes(value as AutomationType);
}

export function normalizeAutomationSettings(type: AutomationType, raw: unknown): AutomationSettings {
  const meta = AUTOMATIONS[type];
  const r = (raw ?? {}) as Partial<AutomationSettings>;
  return {
    enabled: r.enabled === true,
    delayMinutes: meta.delays.some((d) => d.value === r.delayMinutes) ? (r.delayMinutes as number) : meta.defaults.delayMinutes,
    sendTo: r.sendTo === "all" ? "all" : "subscribed",
  };
}
