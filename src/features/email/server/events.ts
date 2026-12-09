import "server-only";

import { customerIdForEmail, getCustomerByEmail, setEmailConsent } from "@/features/customers/server/repo";
import { suppressEmail } from "@/features/marketing/server/suppressions";
import { campaignsCol } from "@/features/email/server/repo";
import type { CampaignStats } from "@/features/email/types";

/** Resend event → the recipient field it stamps (first time only). */
const EVENT_FIELDS: Record<string, string> = {
  "email.delivered": "deliveredAt",
  "email.opened": "openedAt",
  "email.clicked": "clickedAt",
  "email.bounced": "bouncedAt",
  "email.complained": "complainedAt",
};

interface ResendEventData {
  to?: string[] | string;
  tags?: Record<string, string> | { name: string; value: string }[];
  bounce?: { type?: string };
}

function tagValue(tags: ResendEventData["tags"], name: string): string | null {
  if (Array.isArray(tags)) return tags.find((t) => t.name === name)?.value ?? null;
  return tags?.[name] ?? null;
}

function recipientRef(campaignId: string, email: string) {
  return campaignsCol().doc(campaignId).collection("recipients").doc(customerIdForEmail(email));
}

/**
 * Applies one Resend webhook event. Campaign emails (the `campaign` tag) get the event stamped on
 * their recipient doc, once; the report counts those docs, so the campaign doc isn't written on
 * every open. A permanent bounce or a spam complaint becomes a hard suppression, and a complaint
 * unsubscribes, but only for people this store already knows (Resend webhooks cover the whole
 * account, which may send for other projects too).
 */
export async function recordEmailEvent(type: string, data: ResendEventData): Promise<void> {
  const field = EVENT_FIELDS[type];
  const to = Array.isArray(data.to) ? data.to[0] : data.to;
  if (!field || typeof to !== "string") return;
  const email = to.trim().toLowerCase();

  const tag = tagValue(data.tags, "campaign");
  const campaignId = tag && /^[A-Za-z0-9]{1,64}$/.test(tag) ? tag : null;
  if (campaignId) {
    const ref = recipientRef(campaignId, email);
    await ref.firestore.runTransaction(async (tx) => {
      const recipient = await tx.get(ref);
      if (recipient.exists && !recipient.get(field)) tx.update(ref, { [field]: new Date().toISOString() });
    });
  }

  const permanentBounce = type === "email.bounced" && data.bounce?.type?.toLowerCase() === "permanent";
  if (type !== "email.complained" && !permanentBounce) return;
  if (!campaignId && !(await getCustomerByEmail(email))) return;
  if (type === "email.complained") {
    await setEmailConsent({ email, state: "unsubscribed", source: "complaint" });
    await suppressEmail(email, "complained", campaignId);
  } else {
    await suppressEmail(email, "bounced", campaignId);
  }
}

/** Marks the recipient of a campaign whose unsubscribe link was used (counted by the report). */
export async function recordCampaignUnsubscribe(campaignId: string, email: string): Promise<void> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(campaignId)) return;
  const ref = recipientRef(campaignId, email);
  await ref.firestore.runTransaction(async (tx) => {
    const recipient = await tx.get(ref);
    if (recipient.exists && !recipient.get("unsubscribedAt")) tx.update(ref, { unsubscribedAt: new Date().toISOString() });
  });
}

type EventStat = "delivered" | "opened" | "clicked" | "bounced" | "complained" | "unsubscribed";

/** Live event counts for a campaign's report, from its recipient docs (count queries, one per event). */
export async function campaignEventCounts(campaignId: string): Promise<Pick<CampaignStats, EventStat>> {
  const recipients = campaignsCol().doc(campaignId).collection("recipients");
  const fields: [EventStat, string][] = [
    ["delivered", "deliveredAt"],
    ["opened", "openedAt"],
    ["clicked", "clickedAt"],
    ["bounced", "bouncedAt"],
    ["complained", "complainedAt"],
    ["unsubscribed", "unsubscribedAt"],
  ];
  const counts = await Promise.all(fields.map(([, f]) => recipients.where(f, ">", "").count().get().then((s) => s.data().count)));
  return Object.fromEntries(fields.map(([stat], i) => [stat, counts[i]])) as Pick<CampaignStats, EventStat>;
}
