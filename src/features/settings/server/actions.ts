"use server";

import { requirePermission } from "@/features/staff/server/access";
import {
  checkoutSettingsDoc,
  notificationSettingsDoc,
  getNotificationSettings,
  getPolicies,
  policySettingsDoc,
  preferencesDoc,
  shippingSettingsDoc,
  storeSettingsDoc,
  taxSettingsDoc,
} from "@/features/settings/server/loaders";
import {
  readStorefrontPassword,
  writeStorefrontPassword,
} from "@/features/settings/server/storefront-password";
import { actionError, type ActionResult } from "@/features/settings/action-result";
import { str } from "@/features/settings/normalize";
import { sendNotification } from "@/features/notifications/server/send";
import {
  NOTIFICATION_TEMPLATE_IDS,
  type NotificationTemplate,
  type NotificationTemplateId,
} from "@/features/notifications/types";
import { POLICY_HANDLES, type PolicyHandle } from "@/features/content/types";

async function saveDoc(
  doc: { save: (input: unknown) => Promise<unknown> },
  input: unknown,
): Promise<ActionResult> {
  try {
    await doc.save(input);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function saveStoreSettings(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  return saveDoc(storeSettingsDoc, input);
}

export async function saveCheckoutSettings(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  return saveDoc(checkoutSettingsDoc, input);
}

export async function saveShippingSettings(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  return saveDoc(shippingSettingsDoc, input);
}

export async function saveTaxSettings(input: unknown): Promise<ActionResult> {
  await requirePermission("settings");
  return saveDoc(taxSettingsDoc, input);
}

export async function saveNotificationSender(input: {
  senderName: string;
  replyTo: string;
}): Promise<ActionResult> {
  await requirePermission("settings");
  const current = await getNotificationSettings();
  const replyTo = str(input.replyTo, "", 200);
  if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) {
    return { ok: false, error: "Enter a valid reply-to email address." };
  }
  return saveDoc(notificationSettingsDoc, { ...current, senderName: input.senderName, replyTo });
}

function isTemplateId(id: string): id is NotificationTemplateId {
  return (NOTIFICATION_TEMPLATE_IDS as readonly string[]).includes(id);
}

export async function saveNotificationTemplate(
  id: string,
  template: NotificationTemplate,
): Promise<ActionResult> {
  await requirePermission("settings");
  if (!isTemplateId(id)) return { ok: false, error: "Unknown notification." };
  if (!str(template.subject) || !str(template.body, "", 20000)) {
    return { ok: false, error: "Subject and body are required." };
  }
  const current = await getNotificationSettings();
  return saveDoc(notificationSettingsDoc, {
    ...current,
    templates: { ...current.templates, [id]: template },
  });
}

export async function sendTestNotification(
  id: string,
  template: Pick<NotificationTemplate, "subject" | "body">,
): Promise<ActionResult<{ sent: boolean; message: string }>> {
  const access = await requirePermission("settings");
  if (!isTemplateId(id)) return { ok: false, error: "Unknown notification." };
  if (!access.email) return { ok: false, error: "Your account has no email address." };
  const draft = { subject: str(template?.subject, "", 300), body: str(template?.body, "", 20000) };
  if (!draft.subject || !draft.body) return { ok: false, error: "Subject and body are required." };
  const result = await sendNotification({ id, to: access.email, template: draft, force: true });
  return result.sent
    ? { ok: true, sent: true, message: `Test email sent to ${access.email}.` }
    : { ok: true, sent: false, message: `Not sent: ${result.reason}.` };
}

function isPolicyHandle(handle: string): handle is PolicyHandle {
  return (POLICY_HANDLES as readonly string[]).includes(handle);
}

export async function savePolicy(
  handle: string,
  input: { title: string; body: string },
): Promise<ActionResult> {
  await requirePermission("settings");
  if (!isPolicyHandle(handle)) return { ok: false, error: "Unknown policy." };
  const policies = await getPolicies();
  return saveDoc(policySettingsDoc, {
    policies: {
      ...policies,
      [handle]: { handle, title: input.title, body: input.body, updatedAt: new Date().toISOString() },
    },
  });
}

export async function savePreferences(input: {
  title: string;
  metaDescription: string;
  socialImage: { src: string; alt: string } | null;
  passwordEnabled: boolean;
  password: string;
  passwordMessage: string;
}): Promise<ActionResult> {
  await requirePermission("online_store");
  const password = str(input.password, "", 100);
  if (input.passwordEnabled && !password) {
    return { ok: false, error: "Set a password before turning on password protection." };
  }
  try {
    if (password !== (await readStorefrontPassword())) await writeStorefrontPassword(password);
  } catch (err) {
    return actionError(err);
  }
  return saveDoc(preferencesDoc, {
    title: input.title,
    metaDescription: input.metaDescription,
    socialImage: input.socialImage,
    passwordEnabled: input.passwordEnabled,
    passwordMessage: input.passwordMessage,
  });
}
