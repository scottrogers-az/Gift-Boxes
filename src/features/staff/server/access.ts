import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getTokens } from "next-firebase-auth-edge";
import { getAdminAuth, isAdminConfigured } from "@/lib/firebase/admin";
import {
  authCookieOptions,
  isAuthCookieConfigured,
} from "@/lib/auth/cookie-config";
import { hasPermission } from "@/features/staff/permissions";
import { getStaffMember } from "@/features/staff/server/firestore";
import type { StaffAccess, StaffPermission } from "@/features/staff/types";

export interface SessionUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

/** The verified user from the session cookie set by the auth middleware. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isAuthCookieConfigured()) return null;
  try {
    const tokens = await getTokens(await cookies(), authCookieOptions());
    if (!tokens) return null;
    return {
      uid: tokens.decodedToken.uid,
      email: tokens.decodedToken.email ?? null,
      emailVerified: tokens.decodedToken.email_verified === true,
    };
  } catch {
    return null;
  }
});

// The role claim alone is not trusted: removal must take effect before the user's
// ID token expires, so access always comes from the active `staff/{uid}` doc.
const accessForUid = cache(
  async (uid: string, email: string | null): Promise<StaffAccess | null> => {
    if (!isAdminConfigured()) return null;
    try {
      const member = await getStaffMember(uid);
      if (!member || member.status !== "active") return null;
      return {
        uid,
        email: email ?? member.email,
        role: member.role,
        permissions: member.permissions,
      };
    } catch (err) {
      console.error("Staff access lookup failed", err);
      return null;
    }
  },
);

export async function getStaffAccess(): Promise<StaffAccess | null> {
  const user = await getSessionUser();
  if (!user) return null;
  return accessForUid(user.uid, user.email);
}

export function canAccess(
  access: StaffAccess | null,
  scope: StaffPermission,
): boolean {
  return hasPermission(access?.role, access?.permissions, scope);
}

export function isStaffAuthConfigured(): boolean {
  return (
    isAuthCookieConfigured() &&
    isAdminConfigured() &&
    Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID)
  );
}

export const ADMIN_SETUP_PATH = "/admin/setup";

/** For server components and server actions. */
export async function requireStaff(): Promise<StaffAccess> {
  if (!isStaffAuthConfigured()) redirect(ADMIN_SETUP_PATH);
  const user = await getSessionUser();
  if (!user) redirect("/login?redirect=/admin");
  const access = await accessForUid(user.uid, user.email);
  if (!access) redirect("/account");
  return access;
}

export async function requirePermission(
  scope: StaffPermission,
): Promise<StaffAccess> {
  const access = await requireStaff();
  if (!canAccess(access, scope)) redirect("/admin");
  return access;
}

async function staffAccessFromRequest(
  request: Request,
): Promise<StaffAccess | null> {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ") && isAdminConfigured()) {
    try {
      const decoded = await getAdminAuth().verifyIdToken(
        header.slice("Bearer ".length),
      );
      return accessForUid(decoded.uid, decoded.email ?? null);
    } catch {
      return null;
    }
  }
  return getStaffAccess();
}

/** For route handlers: accepts a Bearer ID token or the session cookie. */
export async function authorizeApiRequest(
  request: Request,
  scope: StaffPermission,
): Promise<
  { ok: true; access: StaffAccess } | { ok: false; response: NextResponse }
> {
  if (!isAdminConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Firebase Admin SDK is not configured" },
        { status: 503 },
      ),
    };
  }
  const access = await staffAccessFromRequest(request);
  if (!access) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!canAccess(access, scope)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, access };
}
