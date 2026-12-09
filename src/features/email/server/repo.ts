import "server-only";

import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { normalizeEmailDesign, normalizeUtm, slugify } from "@/features/email/normalize";
import {
  EMPTY_STATS,
  type CampaignAudience,
  type CampaignStats,
  type CampaignStatus,
  type EmailCampaign,
  type EmailDesign,
  type EmailTemplateRecord,
} from "@/features/email/types";

const STATUSES: CampaignStatus[] = ["draft", "scheduled", "sending", "sent", "cancelled", "failed"];

function audienceOf(raw: unknown): CampaignAudience {
  const a = (raw ?? {}) as { kind?: unknown; segmentId?: unknown; segmentName?: unknown };
  return a.kind === "segment" && typeof a.segmentId === "string"
    ? { kind: "segment", segmentId: a.segmentId, segmentName: typeof a.segmentName === "string" ? a.segmentName : "Segment" }
    : { kind: "all" };
}

function count(value: unknown): number {
  return Math.max(0, Math.floor(Number(value) || 0));
}

export function campaignsCol() {
  return getAdminDb().collection("emailCampaigns");
}

function templatesCol() {
  return getAdminDb().collection("emailTemplates");
}

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function campaignFromDoc(snap: DocumentSnapshot): EmailCampaign | null {
  const d = snap.data();
  if (!d) return null;
  const now = new Date().toISOString();
  return {
    id: snap.id,
    name: str(d.name, 120) || "Untitled campaign",
    subject: str(d.subject, 200),
    previewText: str(d.previewText, 200),
    design: normalizeEmailDesign(d.design),
    utm: normalizeUtm(d.utm, `${slugify(str(d.name, 120))}-${snap.id.slice(0, 6)}`),
    status: STATUSES.includes(d.status) ? d.status : "draft",
    audience: audienceOf(d.audience),
    scheduledAt: typeof d.scheduledAt === "string" ? d.scheduledAt : null,
    sentAt: typeof d.sentAt === "string" ? d.sentAt : null,
    stats: Object.fromEntries(Object.keys(EMPTY_STATS).map((k) => [k, count(d.stats?.[k])])) as unknown as CampaignStats,
    chunksTotal: count(d.chunksTotal),
    chunksDone: count(d.chunksDone),
    sendMode: d.sendMode === "queue" || d.sendMode === "inline" ? d.sendMode : null,
    automation: d.automation === "welcome" || d.automation === "abandoned_checkout" ? d.automation : null,
    createdBy: typeof d.createdBy === "string" ? d.createdBy : null,
    createdAt: typeof d.createdAt === "string" ? d.createdAt : now,
    updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : now,
  };
}

export async function getCampaign(id: string): Promise<EmailCampaign | null> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return null;
  return campaignFromDoc(await campaignsCol().doc(id).get());
}

export interface CampaignSummary {
  id: string;
  name: string;
  subject: string;
  status: CampaignStatus;
  stats: CampaignStats;
  sentAt: string | null;
  updatedAt: string;
}

/** List fields only (no designs), for lists and summaries. */
export async function listCampaignSummaries(): Promise<CampaignSummary[]> {
  const snap = await campaignsCol()
    .orderBy("updatedAt", "desc")
    .limit(500)
    .select("name", "subject", "status", "stats", "sentAt", "updatedAt", "automation")
    .get();
  return snap.docs.filter((d) => !d.get("automation")).map((d) => {
    const c = campaignFromDoc(d)!;
    return { id: c.id, name: c.name, subject: c.subject, status: c.status, stats: c.stats, sentAt: c.sentAt, updatedAt: c.updatedAt };
  });
}

export async function createCampaign(input: {
  /** A fixed id (automation emails); creating it twice fails instead of duplicating. */
  id?: string;
  name: string;
  subject: string;
  previewText?: string;
  design: EmailDesign;
  createdBy: string | null;
  automation?: "welcome" | "abandoned_checkout";
}): Promise<string> {
  const ref = input.id ? campaignsCol().doc(input.id) : campaignsCol().doc();
  const now = new Date().toISOString();
  await ref.create({
    name: input.name.slice(0, 120),
    subject: input.subject.slice(0, 200),
    previewText: (input.previewText ?? "").slice(0, 200),
    design: normalizeEmailDesign(input.design),
    utm: normalizeUtm({}, `${slugify(input.name)}-${ref.id.slice(0, 6)}`),
    status: "draft",
    automation: input.automation ?? null,
    createdBy: input.createdBy,
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
}

export class CampaignLockedError extends Error {
  constructor() {
    super("Only draft campaigns can be edited.");
  }
}

export class CampaignConflictError extends Error {
  constructor() {
    super("This campaign was changed in another tab or by someone else. Reload to get the latest version.");
  }
}

/**
 * Saves editor changes. Only drafts change; anything already scheduled or sent is frozen. With
 * `baseUpdatedAt` (the version the editor loaded) a stale tab can't overwrite newer work.
 */
export async function updateCampaignDraft(
  id: string,
  patch: Partial<Pick<EmailCampaign, "name" | "subject" | "previewText" | "design" | "utm">>,
  baseUpdatedAt?: string,
): Promise<EmailCampaign> {
  const ref = campaignsCol().doc(id);
  return getAdminDb().runTransaction(async (tx) => {
    const current = campaignFromDoc(await tx.get(ref));
    if (!current) throw new Error("Campaign not found.");
    if (current.status !== "draft") throw new CampaignLockedError();
    if (baseUpdatedAt && baseUpdatedAt !== current.updatedAt) throw new CampaignConflictError();
    const next: EmailCampaign = {
      ...current,
      ...(patch.name !== undefined ? { name: patch.name.slice(0, 120) || "Untitled campaign" } : {}),
      ...(patch.subject !== undefined ? { subject: patch.subject.slice(0, 200) } : {}),
      ...(patch.previewText !== undefined ? { previewText: patch.previewText.slice(0, 200) } : {}),
      ...(patch.design !== undefined ? { design: normalizeEmailDesign(patch.design) } : {}),
      ...(patch.utm !== undefined ? { utm: normalizeUtm(patch.utm, current.utm.campaign) } : {}),
      updatedAt: new Date().toISOString(),
    };
    tx.update(ref, {
      name: next.name,
      subject: next.subject,
      previewText: next.previewText,
      design: next.design,
      utm: next.utm,
      updatedAt: next.updatedAt,
    });
    return next;
  });
}

export async function deleteDraftCampaign(id: string): Promise<void> {
  const ref = campaignsCol().doc(id);
  await getAdminDb().runTransaction(async (tx) => {
    const current = campaignFromDoc(await tx.get(ref));
    if (!current) return;
    if (current.status !== "draft") throw new CampaignLockedError();
    tx.delete(ref);
  });
}

export async function listSavedTemplates(): Promise<EmailTemplateRecord[]> {
  const snap = await templatesCol().orderBy("createdAt", "desc").limit(100).get();
  return snap.docs.map((doc) => ({
    id: doc.id,
    name: str(doc.get("name"), 120) || "Saved template",
    design: normalizeEmailDesign(doc.get("design")),
    createdAt: str(doc.get("createdAt"), 40),
  }));
}

export async function getSavedTemplate(id: string): Promise<EmailTemplateRecord | null> {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return null;
  const doc = await templatesCol().doc(id).get();
  if (!doc.exists) return null;
  return { id, name: str(doc.get("name"), 120), design: normalizeEmailDesign(doc.get("design")), createdAt: str(doc.get("createdAt"), 40) };
}

export async function saveTemplate(name: string, design: EmailDesign): Promise<string> {
  const ref = templatesCol().doc();
  await ref.create({ name: name.slice(0, 120) || "Saved template", design: normalizeEmailDesign(design), createdAt: new Date().toISOString() });
  return ref.id;
}

export async function deleteTemplate(id: string): Promise<void> {
  if (/^[A-Za-z0-9]{1,64}$/.test(id)) await templatesCol().doc(id).delete();
}
