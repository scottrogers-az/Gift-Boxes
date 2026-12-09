import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { FieldValue, Timestamp, type DocumentData } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { isStaffPermission, isStaffRole } from "@/features/staff/permissions";
import type {
  PermissionGrant,
  StaffInvite,
  StaffMember,
  StaffPermission,
} from "@/features/staff/types";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function appConfigRef() {
  return getAdminDb().collection("appConfig").doc("main");
}

export function staffCol() {
  return getAdminDb().collection("staff");
}

export function invitesCol() {
  return getAdminDb().collection("invites");
}

export async function isStoreClaimed(): Promise<boolean> {
  return (await appConfigRef().get()).exists;
}

function toIso(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

function toPermissions(value: unknown): PermissionGrant[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (p): p is PermissionGrant => p === "*" || isStaffPermission(p),
  );
}

function toStaffMember(
  uid: string,
  data: DocumentData,
): StaffMember | null {
  if (!isStaffRole(data.role)) return null;
  return {
    uid,
    email: typeof data.email === "string" ? data.email : "",
    displayName: typeof data.displayName === "string" ? data.displayName : null,
    role: data.role,
    permissions: toPermissions(data.permissions),
    status: data.status === "active" ? "active" : "removed",
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function toInvite(
  id: string,
  data: DocumentData,
): StaffInvite {
  return {
    id,
    email: typeof data.email === "string" ? data.email : "",
    permissions: toPermissions(data.permissions).filter(isStaffPermission),
    invitedByUid: typeof data.invitedByUid === "string" ? data.invitedByUid : "",
    expiresAt: toIso(data.expiresAt),
    acceptedAt: toIso(data.acceptedAt),
    acceptedByUid:
      typeof data.acceptedByUid === "string" ? data.acceptedByUid : null,
    revokedAt: toIso(data.revokedAt),
    createdAt: toIso(data.createdAt),
  };
}

export function isInvitePending(invite: StaffInvite, now = Date.now()): boolean {
  if (invite.acceptedByUid || invite.revokedAt) return false;
  return !invite.expiresAt || Date.parse(invite.expiresAt) > now;
}

export async function getStaffMember(uid: string): Promise<StaffMember | null> {
  const snap = await staffCol().doc(uid).get();
  if (!snap.exists) return null;
  return toStaffMember(snap.id, snap.data() ?? {});
}

export async function listStaff(): Promise<StaffMember[]> {
  const snap = await staffCol().where("status", "==", "active").get();
  return snap.docs
    .map((d) => toStaffMember(d.id, d.data()))
    .filter((m): m is StaffMember => m !== null)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "owner" ? -1 : 1;
      return a.email.localeCompare(b.email);
    });
}

export async function getInvite(id: string): Promise<StaffInvite | null> {
  const snap = await invitesCol().doc(id).get();
  if (!snap.exists) return null;
  return toInvite(snap.id, snap.data() ?? {});
}

export async function listPendingInvites(): Promise<StaffInvite[]> {
  const snap = await invitesCol().where("acceptedByUid", "==", null).get();
  return snap.docs
    .map((d) => toInvite(d.id, d.data()))
    .filter((i) => isInvitePending(i))
    .sort((a, b) => a.email.localeCompare(b.email));
}

async function findPendingInviteByEmail(
  email: string,
): Promise<StaffInvite | null> {
  const snap = await invitesCol().where("email", "==", email.toLowerCase()).get();
  return (
    snap.docs.map((d) => toInvite(d.id, d.data())).find((i) => isInvitePending(i)) ??
    null
  );
}

export async function findPendingInviteByToken(
  token: string,
): Promise<StaffInvite | null> {
  const snap = await invitesCol()
    .where("tokenHash", "==", hashInviteToken(token))
    .limit(1)
    .get();
  const invite = snap.docs[0] ? toInvite(snap.docs[0].id, snap.docs[0].data()) : null;
  return invite && isInvitePending(invite) ? invite : null;
}

/**
 * Re-inviting an email with a pending invite refreshes it instead of creating a duplicate.
 * Only the token's hash is stored, and each (re)invite rotates it so older links stop working.
 */
export async function upsertInvite(args: {
  email: string;
  permissions: StaffPermission[];
  invitedByUid: string;
}): Promise<{ id: string; token: string }> {
  const email = args.email.toLowerCase();
  const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_TTL_MS);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashInviteToken(token);
  const existing = await findPendingInviteByEmail(email);

  if (existing) {
    await invitesCol().doc(existing.id).update({
      permissions: args.permissions,
      invitedByUid: args.invitedByUid,
      expiresAt,
      tokenHash,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { id: existing.id, token };
  }

  const ref = invitesCol().doc();
  await ref.set({
    email,
    permissions: args.permissions,
    invitedByUid: args.invitedByUid,
    expiresAt,
    tokenHash,
    acceptedByUid: null,
    acceptedAt: null,
    revokedAt: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id, token };
}

export async function revokeInvite(id: string): Promise<void> {
  await invitesCol().doc(id).update({
    revokedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}
