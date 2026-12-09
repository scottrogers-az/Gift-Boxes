"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminDb } from "@/lib/firebase/admin";
import { getQStash, publicAppUrl } from "@/lib/qstash/client";
import { signEmailLink } from "@/lib/signed-link";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { isEmailConfigured } from "@/features/notifications/server/send";
import { getSenderStatus } from "@/features/marketing/server/sender-status";
import { isQStashVerified } from "@/features/jobs/server/schedules";
import { campaignIssues } from "@/features/email/review";
import { QSTASH_REQUIRED_ABOVE } from "@/features/email/limits";
import type { CustomerSegment } from "@/features/email/segments";
import type { CampaignAudience, CampaignStats, CampaignStatus } from "@/features/email/types";
import { SegmentNotFoundError, buildAudience, deleteSegment, getSegment, saveSegment } from "@/features/email/server/audience";
import { campaignFromDoc, campaignsCol, getCampaign } from "@/features/email/server/repo";
import { DISPATCH_PATH, runInlineSend } from "@/features/email/server/sender";

const INLINE_BUDGET_MS = 50_000;

export type AudienceInput = { kind: "all" } | { kind: "segment"; segmentId: string } | { kind: "draft"; segment: unknown };

async function audienceSize(input: AudienceInput): Promise<number> {
  const store = await getStoreSettings();
  if (input.kind === "segment") {
    const segment = await getSegment(input.segmentId);
    if (!segment) throw new SegmentNotFoundError();
    return (await buildAudience({ kind: "segment", segmentId: segment.id, segmentName: segment.name }, store.currencyCode)).length;
  }
  return (await buildAudience(input, store.currencyCode)).length;
}

export async function audienceCountAction(input: AudienceInput): Promise<ActionResult<{ count: number }>> {
  await requirePermission("marketing");
  try {
    return { ok: true, count: await audienceSize(input) };
  } catch (err) {
    if (err instanceof SegmentNotFoundError) return { ok: false, error: err.message };
    return actionError(err, "Couldn't count the audience.");
  }
}

export async function saveSegmentAction(id: unknown, raw: unknown): Promise<ActionResult<{ segment: CustomerSegment }>> {
  await requirePermission("marketing");
  try {
    return { ok: true, segment: await saveSegment(typeof id === "string" ? id : null, raw) };
  } catch (err) {
    return actionError(err, "Couldn't save the segment.");
  }
}

export async function deleteSegmentAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  try {
    if (typeof id === "string") await deleteSegment(id);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the segment.");
  }
}

/**
 * Sends now or schedules. Rules enforced here, not just in the UI: the email passes the review
 * checklist, the sender can send, and QStash is connected and tested for scheduled sends and for
 * more than QSTASH_REQUIRED_ABOVE recipients. Smaller sends without QStash run on this server.
 */
export async function sendCampaignAction(
  id: unknown,
  audienceInput: { kind: "all" } | { kind: "segment"; segmentId: string },
  scheduleAt: unknown,
): Promise<ActionResult<{ status: CampaignStatus; recipients: number }>> {
  await requirePermission("marketing");
  const kind = (audienceInput as { kind?: unknown } | null)?.kind;
  if (kind !== "all" && !(kind === "segment" && typeof (audienceInput as { segmentId?: unknown }).segmentId === "string")) {
    return { ok: false, error: "Choose who to send to." };
  }
  const campaign = typeof id === "string" ? await getCampaign(id) : null;
  if (!campaign) return { ok: false, error: "Campaign not found." };
  if (campaign.automation) return { ok: false, error: "This email belongs to an automation and sends itself." };
  if (campaign.status !== "draft") return { ok: false, error: "This campaign has already been scheduled or sent." };
  const issues = campaignIssues(campaign);
  if (issues.length > 0) return { ok: false, error: issues[0] };
  if (!isEmailConfigured()) return { ok: false, error: "Email isn't set up. Add RESEND_API_KEY and RESEND_FROM_EMAIL." };
  if (!signEmailLink("unsubscribe", "check@example.com")) {
    return { ok: false, error: "Unsubscribe links need COOKIE_SECRET_CURRENT. Set it before sending marketing email." };
  }
  const sender = await getSenderStatus();
  if (sender.state === "public_domain") return { ok: false, error: sender.detail };

  const when = typeof scheduleAt === "string" && scheduleAt ? Date.parse(scheduleAt) : null;
  if (when !== null && (!Number.isFinite(when) || when < Date.now() + 60_000)) {
    return { ok: false, error: "Choose a time at least a minute from now." };
  }

  // Set once the schedule is locked / the dispatch message is accepted, for the error path below.
  let nonce: string | null = null;
  let published = false;
  try {
    let audience: CampaignAudience = { kind: "all" };
    if (audienceInput.kind === "segment") {
      const segment = await getSegment(audienceInput.segmentId);
      if (!segment) throw new SegmentNotFoundError();
      audience = { kind: "segment", segmentId: segment.id, segmentName: segment.name };
    }
    const recipients = await audienceSize(audienceInput);
    if (recipients === 0) return { ok: false, error: "No subscribers match this audience." };
    const verified = await isQStashVerified();
    if ((when !== null || recipients > QSTASH_REQUIRED_ABOVE) && !verified) {
      return {
        ok: false,
        error:
          when !== null
            ? "Scheduling needs QStash. Set it up in Settings → Background jobs."
            : `Sending to more than ${QSTASH_REQUIRED_ABOVE} people needs QStash. Set it up in Settings → Background jobs.`,
      };
    }

    const ref = campaignsCol().doc(campaign.id);
    const scheduledAt = new Date(when ?? Date.now()).toISOString();
    // Ties the dispatch message to this schedule: an older message (say, from before an
    // unschedule) carries a different nonce and is ignored.
    const attemptNonce = randomUUID();
    const locked = await getAdminDb().runTransaction(async (tx) => {
      const current = campaignFromDoc(await tx.get(ref));
      if (current?.status !== "draft") return false;
      tx.update(ref, {
        status: "scheduled",
        audience,
        scheduledAt,
        lastError: null,
        qstashMessageId: null,
        dispatchNonce: attemptNonce,
        dispatchPhase: null,
        dispatchLeaseUntil: 0,
        sendMode: verified ? "queue" : "inline",
      });
      return true;
    });
    if (!locked) return { ok: false, error: "This campaign has already been scheduled or sent." };
    nonce = attemptNonce;

    if (verified) {
      const client = getQStash();
      const appUrl = await publicAppUrl();
      if (!client || !appUrl) throw new Error("QStash isn't reachable.");
      const res = await client.publishJSON({
        url: `${appUrl}${DISPATCH_PATH}`,
        body: { campaignId: campaign.id, nonce: attemptNonce },
        retries: 5,
        deduplicationId: `dispatch-${campaign.id}-${attemptNonce}`,
        ...(when !== null ? { notBefore: Math.floor(when / 1000) } : {}),
      });
      published = true;
      // Only used to delete the message on unschedule; the nonce already guards a stale one.
      await ref.update({ qstashMessageId: res.messageId }).catch((err) => console.warn("[email] couldn't save the QStash message id", err));
    } else {
      after(() => runInlineSend(campaign.id, Date.now() + INLINE_BUDGET_MS));
    }
    revalidatePath(`/admin/marketing/campaigns/${campaign.id}`);
    return { ok: true, status: when !== null ? "scheduled" : "sending", recipients };
  } catch (err) {
    if (err instanceof SegmentNotFoundError) return { ok: false, error: err.message };
    if (published) return actionError(err, "The send started, but the page couldn't confirm it. Refresh to see its progress.");
    // Back to draft only if this attempt's schedule is still in place (never under a running send).
    if (nonce) {
      const ref = campaignsCol().doc(campaign.id);
      await getAdminDb()
        .runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (snap.get("status") === "scheduled" && snap.get("dispatchNonce") === nonce) {
            tx.update(ref, { status: "draft", scheduledAt: null, dispatchNonce: null });
          }
        })
        .catch(() => {});
    }
    return actionError(err, "Couldn't start the send. Nothing was sent.");
  }
}

/** Scheduled → back to draft (the QStash message is deleted); sending → cancelled (unsent recipients are skipped). */
export async function cancelCampaignAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  if (typeof id !== "string") return { ok: false, error: "Campaign not found." };
  const ref = campaignsCol().doc(id);
  try {
    const result = await getAdminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const c = campaignFromDoc(snap);
      if (!c) return null;
      if (c.status === "scheduled") {
        tx.update(ref, { status: "draft", scheduledAt: null, qstashMessageId: null, dispatchNonce: null });
        return { messageId: (snap.get("qstashMessageId") as string | null) ?? null };
      }
      if (c.status === "sending") {
        tx.update(ref, { status: "cancelled" });
        return { messageId: null };
      }
      return null;
    });
    if (!result) return { ok: false, error: "Only scheduled or sending campaigns can be cancelled." };
    if (result.messageId) await getQStash()?.messages.delete(result.messageId).catch(() => {});
    revalidatePath(`/admin/marketing/campaigns/${id}`);
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't cancel the campaign.");
  }
}

/** Continues an inline send that stopped on its time budget. */
export async function resumeCampaignAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  const campaign = typeof id === "string" ? await getCampaign(id) : null;
  if (!campaign || (campaign.status !== "sending" && campaign.status !== "scheduled") || campaign.sendMode !== "inline") {
    return { ok: false, error: "Nothing to resume." };
  }
  after(() => runInlineSend(campaign.id, Date.now() + INLINE_BUDGET_MS));
  return { ok: true };
}

export async function campaignProgressAction(
  id: unknown,
): Promise<
  ActionResult<{ status: CampaignStatus; stats: CampaignStats; chunksDone: number; chunksTotal: number; lastError: string | null; inline: boolean }>
> {
  await requirePermission("marketing");
  if (typeof id !== "string") return { ok: false, error: "Campaign not found." };
  const snap = await campaignsCol().doc(id).get();
  const c = campaignFromDoc(snap);
  if (!c) return { ok: false, error: "Campaign not found." };
  return {
    ok: true,
    status: c.status,
    stats: c.stats,
    chunksDone: c.chunksDone,
    chunksTotal: c.chunksTotal,
    lastError: (snap.get("lastError") as string | null) ?? null,
    inline: c.sendMode === "inline",
  };
}
