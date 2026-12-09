import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getResend } from "@/lib/resend/client";
import { emailLinkUrl, signEmailLink } from "@/lib/signed-link";
import { getQStash, publicAppUrl } from "@/lib/qstash/client";
import type { Customer } from "@/features/customers/types";
import { getSenderIdentity } from "@/features/notifications/server/send";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { cleanEmail } from "@/features/marketing/email-address";
import { personalize, renderEmail } from "@/features/email/render";
import { CHUNK_SIZE, QSTASH_REQUIRED_ABOVE } from "@/features/email/limits";
import { buildAudience } from "@/features/email/server/audience";
import { buildBaseContext, campaignLinkParams, type BaseRenderContext } from "@/features/email/server/context";
import { campaignFromDoc, campaignsCol } from "@/features/email/server/repo";
import { EMPTY_STATS } from "@/features/email/types";

export const DISPATCH_PATH = "/api/email/dispatch";
export const CHUNK_PATH = "/api/email/send-chunk";
export const CHUNK_FAILED_PATH = "/api/email/chunk-failed";

// Every campaign shares one flow-control key, so concurrent sends together stay under Resend's
// default limit of 2 requests a second.
const FLOW_CONTROL = { key: "resend-marketing", rate: 2, period: "1s" as const, parallelism: 2 };
const DISPATCH_LEASE_MS = 90_000;
const INLINE_LEASE_MS = 70_000;

interface RecipientDoc {
  email: string;
  chunk: number;
  /** "skipped": unsubscribed or suppressed between dispatch and their chunk. */
  status: "queued" | "sent" | "failed" | "skipped";
  vars: Record<string, string>;
  resendId?: string;
}

function recipientsCol(campaignId: string) {
  return campaignsCol().doc(campaignId).collection("recipients");
}

function chunkMarker(campaignId: string, chunk: number) {
  return campaignsCol().doc(campaignId).collection("chunks").doc(String(chunk));
}

function recipientVars(c: Customer, shopName: string): Record<string, string> {
  const address = c.addresses.find((a) => a.id === c.defaultAddressId) ?? c.addresses[0];
  return {
    first_name: c.firstName ?? "",
    last_name: c.lastName ?? "",
    email: c.email,
    city: address?.city ?? "",
    province: address?.province ?? "",
    country: address?.country ?? "",
    shop_name: shopName,
  };
}

export type DispatchOutcome =
  | { outcome: "started"; recipients: number; mode: "queue" | "inline" }
  | { outcome: "empty" }
  | { outcome: "busy" }
  | { outcome: "skipped" };

async function deleteRecipients(campaignId: string): Promise<void> {
  for (;;) {
    const snap = await recipientsCol(campaignId).limit(400).get();
    if (snap.empty) return;
    const batch = getAdminDb().batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/**
 * Starts a campaign in resumable phases: "claimed" → "frozen" (the audience written to
 * `recipients/`, chunks of 100, and the render context snapshotted so every recipient sees the
 * same products) → "done" (chunks queued). Only the message carrying the campaign's current
 * `dispatchNonce` may run, so a message from an earlier schedule can't start a rescheduled send.
 * A lease stops two dispatches running at once; while one holds it others get "busy" (the
 * QStash route answers 503 so it retries), and an expired lease lets a crashed dispatch resume.
 * An empty audience puts the campaign back to draft, as Shopify does.
 */
export async function dispatchCampaign(campaignId: string, mode: "queue" | "inline", nonce: string): Promise<DispatchOutcome> {
  const ref = campaignsCol().doc(campaignId);
  const claim = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const c = campaignFromDoc(snap);
    if (!c || snap.get("dispatchNonce") !== nonce) return { result: "skipped" as const };
    const phase = (snap.get("dispatchPhase") as string | undefined) ?? "claimed";
    const resumable = c.status === "sending" && phase !== "done";
    if (c.status !== "scheduled" && !resumable) return { result: "skipped" as const };
    if (resumable && Number(snap.get("dispatchLeaseUntil") ?? 0) > Date.now()) return { result: "busy" as const };
    tx.update(ref, {
      status: "sending",
      dispatchPhase: c.status === "scheduled" ? "claimed" : phase,
      dispatchLeaseUntil: Date.now() + DISPATCH_LEASE_MS,
      sendMode: mode,
    });
    return { result: "claimed" as const, campaign: c, phase: c.status === "scheduled" ? "claimed" : phase };
  });
  if (claim.result !== "claimed") return { outcome: claim.result };

  try {
    let recipients = claim.campaign.stats.recipients;
    let chunksTotal = claim.campaign.chunksTotal;
    if (claim.phase === "claimed") {
      const store = await getStoreSettings();
      const audience = (await buildAudience(claim.campaign.audience, store.currencyCode, { fresh: true })).filter((c) => cleanEmail(c.email));
      if (audience.length === 0) {
        await ref.update({ status: "draft", scheduledAt: null, dispatchNonce: null, dispatchPhase: null, lastError: "No subscribers matched the audience when it was due to send." });
        return { outcome: "empty" };
      }
      if (mode === "inline" && audience.length > QSTASH_REQUIRED_ABOVE) {
        throw new DispatchPermanentError(`The audience grew past ${QSTASH_REQUIRED_ABOVE} people. Set up QStash to send to it.`);
      }
      // A resumed dispatch starts from a clean list, so nobody who left the audience is mailed.
      await deleteRecipients(campaignId);
      const snapshot = await buildBaseContext(claim.campaign.design);
      for (let i = 0; i < audience.length; i += 400) {
        const batch = getAdminDb().batch();
        audience.slice(i, i + 400).forEach((c, j) => {
          const doc: RecipientDoc = { email: c.email, chunk: Math.floor((i + j) / CHUNK_SIZE), status: "queued", vars: recipientVars(c, store.name) };
          batch.set(recipientsCol(campaignId).doc(c.id), doc);
        });
        await batch.commit();
      }
      recipients = audience.length;
      chunksTotal = Math.ceil(audience.length / CHUNK_SIZE);
      await ref.update({
        renderSnapshot: snapshot,
        chunksTotal,
        chunksDone: 0,
        stats: { ...EMPTY_STATS, recipients },
        dispatchPhase: "frozen",
        lastError: null,
      });
    }
    if (mode === "queue") await enqueueChunks(campaignId, chunksTotal);
    await ref.update({ dispatchPhase: "done", dispatchLeaseUntil: 0 });
    return { outcome: "started", recipients, mode };
  } catch (err) {
    const lastError = err instanceof Error ? err.message.slice(0, 300) : "Dispatch failed";
    // Only a permanent problem fails the campaign; otherwise the lease is released and the
    // campaign stays resumable, so QStash's retry (or Resume) picks up from the same phase.
    await ref.update(
      err instanceof DispatchPermanentError ? { status: "failed", dispatchLeaseUntil: 0, lastError } : { dispatchLeaseUntil: 0, lastError },
    );
    throw err;
  }
}

class DispatchPermanentError extends Error {}

// Chunk messages are deduplicated per campaign and chunk, so re-queueing after a resumed dispatch
// can't send a chunk twice.
async function enqueueChunks(campaignId: string, chunksTotal: number): Promise<void> {
  const client = getQStash();
  const appUrl = await publicAppUrl();
  if (!client || !appUrl) throw new Error("QStash isn't available to queue the send.");
  const messages = Array.from({ length: chunksTotal }, (_, chunk) => ({
    url: `${appUrl}${CHUNK_PATH}`,
    body: { campaignId, chunk },
    retries: 3,
    deduplicationId: `${campaignId}-${chunk}`,
    failureCallback: `${appUrl}${CHUNK_FAILED_PATH}`,
    flowControl: FLOW_CONTROL,
  }));
  for (let i = 0; i < messages.length; i += 100) await client.batchJSON(messages.slice(i, i + 100));
}

async function chunkCounts(campaignId: string, chunk: number): Promise<{ sent: number; failed: number }> {
  const base = recipientsCol(campaignId).where("chunk", "==", chunk);
  const [sent, failed] = await Promise.all([
    base.where("status", "==", "sent").count().get(),
    base.where("status", "==", "failed").count().get(),
  ]);
  return { sent: sent.data().count, failed: failed.data().count };
}

/**
 * Counts a chunk once (a marker doc per chunk), from its recipient docs, and closes the campaign
 * after the last one: "sent", or "failed" if nothing at all was delivered.
 */
async function finishChunk(campaignId: string, chunk: number): Promise<void> {
  const ref = campaignsCol().doc(campaignId);
  const { sent, failed } = await chunkCounts(campaignId, chunk);
  await getAdminDb().runTransaction(async (tx) => {
    const [marker, snap] = await Promise.all([tx.get(chunkMarker(campaignId, chunk)), tx.get(ref)]);
    if (marker.exists) return;
    const c = campaignFromDoc(snap);
    if (!c) return;
    const done = c.chunksDone + 1;
    const last = done >= c.chunksTotal && c.status === "sending";
    tx.create(chunkMarker(campaignId, chunk), { sent, failed, at: new Date().toISOString() });
    tx.update(ref, {
      chunksDone: done,
      "stats.sent": FieldValue.increment(sent),
      "stats.failed": FieldValue.increment(failed),
      ...(last ? { status: c.stats.sent + sent > 0 ? "sent" : "failed", sentAt: new Date().toISOString() } : {}),
    });
  });
}

export class RetryableSendError extends Error {}

/**
 * Sends one chunk as a single Resend batch. Already-sent recipients are skipped and the Resend
 * idempotency key covers a retry after a lost response. Rate limits, Resend outages, concurrent
 * requests with the same key (409) and any failure after Resend accepted the batch throw
 * RetryableSendError, so the chunk is retried instead of being marked failed; other Resend errors
 * mark the chunk's recipients failed.
 */
export async function sendCampaignChunk(campaignId: string, chunk: number): Promise<void> {
  const snap = await campaignsCol().doc(campaignId).get();
  const campaign = campaignFromDoc(snap);
  if (!campaign || campaign.status !== "sending") return;
  if ((await chunkMarker(campaignId, chunk).get()).exists) return;

  const pendingDocs = (await recipientsCol(campaignId).where("chunk", "==", chunk).where("status", "==", "queued").get()).docs;
  if (pendingDocs.length === 0) return finishChunk(campaignId, chunk);
  if (!signEmailLink("unsubscribe", "check@example.com")) {
    return failChunk(campaignId, chunk, "Unsubscribe links need COOKIE_SECRET_CURRENT, so nothing was sent.");
  }

  // The audience was frozen at dispatch; anyone who unsubscribed, bounced or complained since is skipped.
  const db = getAdminDb();
  const [customers, suppressions] = await Promise.all([
    db.getAll(...pendingDocs.map((d) => db.collection("customers").doc(d.id))),
    db.getAll(...pendingDocs.map((d) => db.collection("emailSuppressions").doc(d.id))),
  ]);
  const leaving = pendingDocs.filter(
    (_, i) =>
      customers[i].get("emailMarketingConsent.state") !== "subscribed" ||
      ["bounced", "complained", "manual"].includes(suppressions[i].get("reason")),
  );
  if (leaving.length > 0) {
    const batch = db.batch();
    leaving.forEach((d) => batch.update(d.ref, { status: "skipped" }));
    await batch.commit();
  }
  const queued = pendingDocs.filter((d) => !leaving.includes(d));
  if (queued.length === 0) return finishChunk(campaignId, chunk);

  const resend = getResend();
  const sender = await getSenderIdentity();
  if (!resend || !sender) throw new RetryableSendError("Resend isn't configured.");
  const base = snap.get("renderSnapshot") as BaseRenderContext;
  const linkParams = campaignLinkParams(campaign);

  const emails = queued.map((doc) => {
    const r = doc.data() as RecipientDoc;
    const signature = signEmailLink("unsubscribe", r.email);
    const oneClick = signature
      ? `${base.appUrl}/api/email/unsubscribe?e=${encodeURIComponent(r.email)}&s=${signature}&c=${campaignId}`
      : null;
    const pageUrl = emailLinkUrl(base.appUrl, "/unsubscribe", "unsubscribe", r.email);
    const { html, text } = renderEmail(campaign.design, {
      ...base,
      vars: r.vars,
      unsubscribeUrl: pageUrl ? `${pageUrl}&c=${campaignId}` : null,
      linkParams,
      previewText: campaign.previewText,
    });
    return {
      from: sender.from,
      to: r.email,
      subject: personalize(campaign.subject, r.vars).slice(0, 200),
      html,
      text,
      ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
      ...(oneClick ? { headers: { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
      tags: [{ name: "campaign", value: campaignId }],
    };
  });

  const { data, error } = await resend.batch.send(emails, { idempotencyKey: `campaign-${campaignId}-${chunk}` });
  if (error) {
    const code = error.statusCode;
    if (code === null || code === 409 || code === 429 || code >= 500) throw new RetryableSendError(error.message);
    await failChunk(campaignId, chunk, error.message);
    return;
  }
  try {
    const ids = data?.data ?? [];
    const batch = getAdminDb().batch();
    queued.forEach((doc, i) => batch.update(doc.ref, { status: "sent", resendId: ids[i]?.id ?? null, sentAt: new Date().toISOString() }));
    await batch.commit();
    await finishChunk(campaignId, chunk);
  } catch (err) {
    // Resend has the batch; the retry hits the same idempotency key, so nobody is mailed twice.
    throw new RetryableSendError(err instanceof Error ? err.message : "Couldn't record the send.");
  }
}

/** Marks a chunk's unsent recipients failed and counts the chunk (also QStash's failure callback). */
export async function failChunk(campaignId: string, chunk: number, reason: string): Promise<void> {
  const queued = await recipientsCol(campaignId).where("chunk", "==", chunk).where("status", "==", "queued").get();
  const batch = getAdminDb().batch();
  queued.docs.forEach((doc) => batch.update(doc.ref, { status: "failed", error: reason.slice(0, 300) }));
  await batch.commit();
  await campaignsCol().doc(campaignId).update({ lastError: reason.slice(0, 300) });
  await finishChunk(campaignId, chunk);
}

/**
 * Without QStash (at most QSTASH_REQUIRED_ABOVE recipients) the dispatch and chunks run here,
 * paced for Resend, until `deadline`, holding a lease so a Resume click can't run alongside.
 * Whatever is left can be resumed from the campaign page.
 */
export async function runInlineSend(campaignId: string, deadline: number): Promise<void> {
  const ref = campaignsCol().doc(campaignId);
  const lease = Date.now() + INLINE_LEASE_MS;
  const nonce = await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const c = campaignFromDoc(snap);
    const busy = Number(snap.get("inlineLeaseUntil") ?? 0) > Date.now();
    if (!c || busy || (c.status !== "sending" && c.status !== "scheduled") || c.sendMode === "queue") return null;
    tx.update(ref, { inlineLeaseUntil: lease });
    return (snap.get("dispatchNonce") as string | undefined) ?? null;
  });
  if (!nonce) return;
  try {
    const dispatched = await dispatchCampaign(campaignId, "inline", nonce);
    if (dispatched.outcome === "empty" || dispatched.outcome === "busy") return;
    const campaign = campaignFromDoc(await ref.get());
    if (!campaign || campaign.status !== "sending") return;
    for (let chunk = 0; chunk < campaign.chunksTotal; chunk++) {
      if (Date.now() > Math.min(deadline, lease - 5_000)) return;
      if ((await chunkMarker(campaignId, chunk).get()).exists) continue;
      try {
        await sendCampaignChunk(campaignId, chunk);
      } catch (err) {
        console.error("[email] inline chunk failed", campaignId, chunk, err);
        if (!(err instanceof RetryableSendError)) await failChunk(campaignId, chunk, err instanceof Error ? err.message : "Send failed");
        return;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  } finally {
    await ref.update({ inlineLeaseUntil: 0 }).catch(() => {});
  }
}
