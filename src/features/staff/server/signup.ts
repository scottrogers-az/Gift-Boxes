import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import {
  appConfigRef,
  findPendingInviteByToken,
  hashInviteToken,
  invitesCol,
  isInvitePending,
  isStoreClaimed,
  staffCol,
  toInvite,
} from "@/features/staff/server/firestore";
import type { StaffInvite, StaffRole } from "@/features/staff/types";

export type SignupKind = StaffRole | "customer";

export type SignupResult =
  | { ok: true; uid: string; kind: SignupKind }
  | { ok: false; status: number; error: string };

class GateLostError extends Error {}

function getBootstrapOwnerEmail(): string | null {
  const value = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  return value || null;
}

function isEmailTaken(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "auth/email-already-exists"
  );
}

function userProfile(uid: string, email: string, displayName: string) {
  return {
    uid,
    email,
    displayName,
    photoURL: null,
    phone: null,
    smsOptIn: false,
    billingAddress: null,
    shippingAddress: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

function staffDoc(
  uid: string,
  email: string,
  displayName: string,
  role: StaffRole,
  permissions: string[],
) {
  return {
    uid,
    email,
    displayName,
    role,
    permissions,
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function createAuthUser(
  email: string,
  password: string,
  displayName: string,
): Promise<{ uid: string } | SignupResult> {
  try {
    const rec = await getAdminAuth().createUser({ email, password, displayName });
    return { uid: rec.uid };
  } catch (err) {
    if (isEmailTaken(err)) {
      return { ok: false, status: 409, error: "An account already exists for this email." };
    }
    console.error("createUser failed", err);
    return { ok: false, status: 500, error: "Could not create account." };
  }
}

/** The single account-creation funnel; the client signs in afterwards with the same credentials. */
export async function performSignup(args: {
  email: string;
  password: string;
  displayName?: string | null;
  inviteToken?: string | null;
}): Promise<SignupResult> {
  const email = args.email.trim().toLowerCase();
  if (!email.includes("@") || !args.password || args.password.length < 6) {
    return { ok: false, status: 400, error: "Enter a valid email and a password of at least 6 characters." };
  }
  const displayName = args.displayName?.trim() || email.split("@")[0];

  if (!(await isStoreClaimed())) {
    return ownerSignup(email, args.password, displayName);
  }

  if (!args.inviteToken) return customerSignup(email, args.password, displayName);

  // Staff access needs the secret link token as well as the invited email, so knowing
  // (or pre-registering) an invited address is not enough to take the invite.
  const invite = await findPendingInviteByToken(args.inviteToken);
  if (!invite || invite.email !== email) {
    return { ok: false, status: 403, error: "That invitation is no longer valid." };
  }
  return staffSignup(invite, hashInviteToken(args.inviteToken), email, args.password, displayName);
}

async function ownerSignup(
  email: string,
  password: string,
  displayName: string,
): Promise<SignupResult> {
  const pin = getBootstrapOwnerEmail();
  if (pin && pin !== email) {
    return { ok: false, status: 403, error: "This store hasn't been set up yet." };
  }

  const created = await createAuthUser(email, password, displayName);
  if (!("uid" in created)) return created;
  const { uid } = created;
  const db = getAdminDb();

  try {
    await getAdminAuth().setCustomUserClaims(uid, { role: "owner", permissions: ["*"] });
    await db.runTransaction(async (tx) => {
      // Re-check inside the transaction so two simultaneous first signups can't both claim.
      if ((await tx.get(appConfigRef())).exists) throw new GateLostError();
      tx.set(appConfigRef(), { ownerUid: uid, createdAt: FieldValue.serverTimestamp() });
      tx.set(staffCol().doc(uid), staffDoc(uid, email, displayName, "owner", ["*"]));
      tx.set(db.collection("users").doc(uid), userProfile(uid, email, displayName));
    });
    return { ok: true, uid, kind: "owner" };
  } catch (err) {
    await getAdminAuth().deleteUser(uid).catch(() => {});
    if (err instanceof GateLostError) {
      return { ok: false, status: 409, error: "This store has already been claimed. Please sign up again." };
    }
    console.error("Owner signup failed", err);
    return { ok: false, status: 500, error: "Could not complete signup." };
  }
}

async function staffSignup(
  invite: StaffInvite,
  tokenHash: string,
  email: string,
  password: string,
  displayName: string,
): Promise<SignupResult> {
  const created = await createAuthUser(email, password, displayName);
  if (!("uid" in created)) return created;
  const { uid } = created;
  const db = getAdminDb();
  const inviteRef = invitesCol().doc(invite.id);

  try {
    await getAdminAuth().setCustomUserClaims(uid, {
      role: "staff",
      permissions: invite.permissions,
    });
    await db.runTransaction(async (tx) => {
      const data = (await tx.get(inviteRef)).data();
      // A re-invite rotates the token and may change permissions, so the hash must still match.
      const stillPending =
        data !== undefined &&
        data.tokenHash === tokenHash &&
        isInvitePending(toInvite(invite.id, data));
      if (!stillPending) throw new GateLostError();

      tx.set(
        staffCol().doc(uid),
        staffDoc(uid, email, displayName, "staff", invite.permissions),
      );
      tx.set(db.collection("users").doc(uid), userProfile(uid, email, displayName));
      tx.update(inviteRef, {
        acceptedByUid: uid,
        acceptedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return { ok: true, uid, kind: "staff" };
  } catch (err) {
    await getAdminAuth().deleteUser(uid).catch(() => {});
    if (err instanceof GateLostError) {
      return { ok: false, status: 403, error: "That invitation is no longer valid." };
    }
    console.error("Staff signup failed", err);
    return { ok: false, status: 500, error: "Could not complete signup." };
  }
}

async function customerSignup(
  email: string,
  password: string,
  displayName: string,
): Promise<SignupResult> {
  const created = await createAuthUser(email, password, displayName);
  if (!("uid" in created)) return created;
  const { uid } = created;

  try {
    await getAdminDb()
      .collection("users")
      .doc(uid)
      .set(userProfile(uid, email, displayName));
    return { ok: true, uid, kind: "customer" };
  } catch (err) {
    await getAdminAuth().deleteUser(uid).catch(() => {});
    console.error("Customer signup failed", err);
    return { ok: false, status: 500, error: "Could not complete signup." };
  }
}
