"use server";

import { revalidatePath } from "next/cache";
import { getResend } from "@/lib/resend/client";
import { emailLinkUrl } from "@/lib/signed-link";
import { requirePermission } from "@/features/staff/server/access";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { getSenderIdentity } from "@/features/notifications/server/send";
import { cleanEmail } from "@/features/marketing/email-address";
import { forPreview, personalize, renderEmail } from "@/features/email/render";
import { normalizeEmailDesign } from "@/features/email/normalize";
import { findTemplate } from "@/features/email/templates";
import { buildBaseContext, campaignLinkParams, SAMPLE_VARS, sampleCart, themeBrandSettings } from "@/features/email/server/context";
import { getStoreSettings } from "@/features/settings/server/loaders";
import {
  CampaignConflictError,
  CampaignLockedError,
  createCampaign,
  deleteDraftCampaign,
  deleteTemplate,
  getCampaign,
  getSavedTemplate,
  saveTemplate,
  updateCampaignDraft,
} from "@/features/email/server/repo";
import type { CampaignUtm, EmailCampaign, EmailDesign } from "@/features/email/types";

const MAX_TEST_RECIPIENTS = 5;

function describe(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof CampaignLockedError || err instanceof CampaignConflictError) return { ok: false, error: err.message };
  return actionError(err, fallback);
}

/** New draft from a starter template id or a saved template (`saved:<id>`). */
export async function createCampaignAction(templateId: unknown): Promise<ActionResult<{ id: string }>> {
  const access = await requirePermission("marketing");
  try {
    let design: EmailDesign | null = null;
    let subject = "";
    let name = "Untitled campaign";
    if (typeof templateId === "string" && templateId.startsWith("saved:")) {
      const saved = await getSavedTemplate(templateId.slice(6));
      if (saved) {
        design = saved.design;
        name = saved.name;
      }
    } else {
      const starter = findTemplate(typeof templateId === "string" ? templateId : "blank") ?? findTemplate("blank");
      if (starter) {
        design = starter.build();
        subject = starter.subject;
        name = starter.id === "blank" ? "Untitled campaign" : starter.name;
      }
    }
    if (!design) return { ok: false, error: "Template not found." };
    if (Object.keys(design.settings).length === 0) design = { ...design, settings: await themeBrandSettings() };
    const id = await createCampaign({ name, subject, design, createdBy: access.uid });
    revalidatePath("/admin/marketing/campaigns");
    return { ok: true, id };
  } catch (err) {
    return actionError(err, "Couldn't create the campaign.");
  }
}

export interface CampaignDraftInput {
  name?: string;
  subject?: string;
  previewText?: string;
  design?: EmailDesign;
  utm?: CampaignUtm;
  /** The version the editor last loaded or saved; a mismatch means someone else changed it. */
  baseUpdatedAt?: string;
}

export async function saveCampaignDraftAction(id: unknown, input: CampaignDraftInput): Promise<ActionResult<{ campaign: EmailCampaign }>> {
  await requirePermission("marketing");
  if (typeof id !== "string") return { ok: false, error: "Campaign not found." };
  try {
    const campaign = await updateCampaignDraft(
      id,
      {
        ...(typeof input.name === "string" ? { name: input.name } : {}),
        ...(typeof input.subject === "string" ? { subject: input.subject } : {}),
        ...(typeof input.previewText === "string" ? { previewText: input.previewText } : {}),
        ...(input.design ? { design: input.design } : {}),
        ...(input.utm ? { utm: input.utm } : {}),
      },
      typeof input.baseUpdatedAt === "string" ? input.baseUpdatedAt : undefined,
    );
    return { ok: true, campaign };
  } catch (err) {
    return describe(err, "Couldn't save the campaign.");
  }
}

/** The editor preview: the design rendered with sample personalisation. */
export async function renderPreviewAction(
  campaign: { id: string; utm: CampaignUtm },
  rawDesign: unknown,
  previewText: unknown,
): Promise<ActionResult<{ html: string }>> {
  await requirePermission("marketing");
  try {
    const design = normalizeEmailDesign(rawDesign);
    const [base, store] = await Promise.all([buildBaseContext(design), getStoreSettings()]);
    const cart = design.blocks.some((b) => b.type === "cart") ? await sampleCart(base.appUrl, store.currencyCode) : null;
    const { html } = renderEmail(design, {
      cart,
      ...base,
      vars: { ...SAMPLE_VARS, shop_name: base.storeName },
      unsubscribeUrl: `${base.appUrl}/unsubscribe`,
      linkParams: campaignLinkParams(campaign),
      previewText: typeof previewText === "string" ? previewText : "",
    });
    return { ok: true, html: forPreview(html) };
  } catch (err) {
    return actionError(err, "Couldn't render the preview.");
  }
}

/**
 * Sends the saved draft to up to 5 addresses, personalised with sample values. Each test carries
 * a real unsubscribe link for its recipient, so the footer can be checked end to end.
 */
export async function sendTestEmailAction(id: unknown, rawRecipients: unknown): Promise<ActionResult<{ sent: number; dropped: number }>> {
  await requirePermission("marketing");
  const campaign = typeof id === "string" ? await getCampaign(id) : null;
  if (!campaign) return { ok: false, error: "Campaign not found." };
  const valid = (Array.isArray(rawRecipients) ? rawRecipients : []).map(cleanEmail).filter((e): e is string => e !== null);
  const recipients = Array.from(new Set(valid)).slice(0, MAX_TEST_RECIPIENTS);
  if (recipients.length === 0) return { ok: false, error: "Enter at least one valid email address." };
  if (!campaign.subject.trim()) return { ok: false, error: "Add a subject line first." };
  const [resend, sender] = [getResend(), await getSenderIdentity()];
  if (!resend || !sender) return { ok: false, error: "Email isn't set up. Add RESEND_API_KEY and RESEND_FROM_EMAIL." };
  try {
    const [base, store] = await Promise.all([buildBaseContext(campaign.design), getStoreSettings()]);
    const vars = { ...SAMPLE_VARS, shop_name: base.storeName };
    const cart = campaign.design.blocks.some((b) => b.type === "cart") ? await sampleCart(base.appUrl, store.currencyCode) : null;
    const { error } = await resend.batch.send(
      recipients.map((to) => {
        const { html, text } = renderEmail(campaign.design, {
          ...base,
          cart,
          vars,
          unsubscribeUrl: emailLinkUrl(base.appUrl, "/unsubscribe", "unsubscribe", to),
          // No mc: an order after clicking a test email shouldn't count for the campaign.
          linkParams: { ...campaignLinkParams(campaign), mc: "" },
          previewText: campaign.previewText,
        });
        return {
          from: sender.from,
          to,
          subject: `[Test] ${personalize(campaign.subject, vars)}`.slice(0, 200),
          html,
          text,
          ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
        };
      }),
    );
    if (error) return { ok: false, error: `Resend: ${error.message}` };
    return { ok: true, sent: recipients.length, dropped: new Set(valid).size - recipients.length };
  } catch (err) {
    return actionError(err, "Couldn't send the test email.");
  }
}

export async function deleteCampaignAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  if (typeof id !== "string") return { ok: false, error: "Campaign not found." };
  if ((await getCampaign(id))?.automation) return { ok: false, error: "Automation emails can't be deleted. Turn the automation off instead." };
  try {
    await deleteDraftCampaign(id);
    revalidatePath("/admin/marketing/campaigns");
    return { ok: true };
  } catch (err) {
    return describe(err, "Couldn't delete the campaign.");
  }
}

export async function duplicateCampaignAction(id: unknown): Promise<ActionResult<{ id: string }>> {
  const access = await requirePermission("marketing");
  const campaign = typeof id === "string" ? await getCampaign(id) : null;
  if (!campaign) return { ok: false, error: "Campaign not found." };
  try {
    const newId = await createCampaign({
      name: `Copy of ${campaign.name}`,
      subject: campaign.subject,
      design: campaign.design,
      createdBy: access.uid,
    });
    revalidatePath("/admin/marketing/campaigns");
    return { ok: true, id: newId };
  } catch (err) {
    return actionError(err, "Couldn't duplicate the campaign.");
  }
}

export async function saveAsTemplateAction(id: unknown, name: unknown): Promise<ActionResult<{ templateId: string }>> {
  await requirePermission("marketing");
  const campaign = typeof id === "string" ? await getCampaign(id) : null;
  if (!campaign) return { ok: false, error: "Campaign not found." };
  try {
    const templateId = await saveTemplate(typeof name === "string" && name.trim() ? name.trim() : campaign.name, campaign.design);
    return { ok: true, templateId };
  } catch (err) {
    return actionError(err, "Couldn't save the template.");
  }
}

export async function deleteTemplateAction(id: unknown): Promise<ActionResult> {
  await requirePermission("marketing");
  try {
    if (typeof id === "string") await deleteTemplate(id);
    revalidatePath("/admin/marketing/campaigns");
    return { ok: true };
  } catch (err) {
    return actionError(err, "Couldn't delete the template.");
  }
}
