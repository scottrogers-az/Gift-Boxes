import { NextResponse } from "next/server";
import { getAdminAuth, isAdminConfigured } from "@/lib/firebase/admin";
import { sendWelcomeEmailViaResend } from "@/lib/resend/welcome-email";

export async function POST(request: Request) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { sent: false, reason: "Firebase Admin SDK is not configured" },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : null;

  if (!token) {
    return NextResponse.json({ error: "Missing bearer token" }, { status: 401 });
  }

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token);
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const email = decoded.email;
  if (!email) {
    return NextResponse.json({ error: "Token has no email" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const displayName: string =
    typeof body?.displayName === "string" && body.displayName.trim()
      ? body.displayName.trim()
      : email.split("@")[0];

  const result = await sendWelcomeEmailViaResend({ to: email, displayName });
  return NextResponse.json(result);
}
