import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { performSignup } from "@/features/staff/server/signup";
import { cleanEmail, subscribeEmail } from "@/features/marketing/server/subscribe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "Sign up is unavailable until Firebase is configured." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
    displayName?: unknown;
    inviteToken?: unknown;
    acceptsMarketing?: unknown;
  } | null;

  if (typeof body?.email !== "string" || typeof body.password !== "string") {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  const result = await performSignup({
    email: body.email,
    password: body.password,
    displayName: typeof body.displayName === "string" ? body.displayName : null,
    inviteToken: typeof body.inviteToken === "string" ? body.inviteToken : null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const email = cleanEmail(body.email);
  if (result.kind === "customer" && body.acceptsMarketing === true && email) {
    // Best effort: the account exists either way.
    await subscribeEmail(email, "account").catch((err) => console.error("Signup opt-in failed", err));
  }
  return NextResponse.json({ ok: true, kind: result.kind });
}
