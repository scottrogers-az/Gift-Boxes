"use server";

import { revalidatePath } from "next/cache";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth } from "@/lib/firebase/admin";
import { getStoreName } from "@/features/settings/server/loaders";
import { canAccess, requirePermission } from "@/features/staff/server/access";
import {
  getInvite,
  getStaffMember,
  isInvitePending,
  revokeInvite,
  staffCol,
  upsertInvite,
} from "@/features/staff/server/firestore";
import {
  buildInviteLink,
  sendInviteEmail,
} from "@/features/staff/server/invite-email";
import { isStaffPermission } from "@/features/staff/permissions";

const USERS_PATH = "/admin/settings/users";

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

async function hasAccount(email: string): Promise<boolean> {
  try {
    await getAdminAuth().getUserByEmail(email);
    return true;
  } catch {
    return false;
  }
}

export async function inviteStaff(input: {
  email: string;
  permissions: string[];
}): Promise<ActionResult<{ link: string; emailed: boolean }>> {
  const access = await requirePermission("staff");

  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  const permissions = Array.from(new Set(input.permissions)).filter(isStaffPermission);
  if (permissions.length === 0) {
    return { ok: false, error: "Choose at least one permission." };
  }
  // Staff can't hand out permissions they don't hold themselves.
  if (permissions.some((p) => !canAccess(access, p))) {
    return { ok: false, error: "You can only grant permissions you have." };
  }
  if (await hasAccount(email)) {
    return {
      ok: false,
      error: "That email already has an account. Invites are for new accounts only.",
    };
  }

  const { token } = await upsertInvite({ email, permissions, invitedByUid: access.uid });
  const link = buildInviteLink(email, token);
  const emailed = await sendInviteEmail({ to: email, link, storeName: await getStoreName() });

  revalidatePath(USERS_PATH);
  return { ok: true, link, emailed };
}

export async function revokeStaffInvite(inviteId: string): Promise<ActionResult> {
  await requirePermission("staff");
  const invite = await getInvite(inviteId);
  if (!invite || !isInvitePending(invite)) {
    return { ok: false, error: "That invitation is no longer pending." };
  }
  await revokeInvite(inviteId);
  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function removeStaffMember(uid: string): Promise<ActionResult> {
  const access = await requirePermission("staff");
  if (uid === access.uid) {
    return { ok: false, error: "You can't remove yourself." };
  }
  const member = await getStaffMember(uid);
  if (!member || member.status !== "active") {
    return { ok: false, error: "Staff member not found." };
  }
  if (member.role === "owner") {
    return { ok: false, error: "The store owner can't be removed." };
  }

  await staffCol().doc(uid).update({
    status: "removed",
    permissions: [],
    updatedAt: FieldValue.serverTimestamp(),
  });
  const auth = getAdminAuth();
  await auth.setCustomUserClaims(uid, null).catch(() => {});
  // Ends their sessions so the stale role claim stops reaching Firestore rules.
  await auth.revokeRefreshTokens(uid).catch(() => {});

  revalidatePath(USERS_PATH);
  return { ok: true };
}
