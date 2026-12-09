import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyEmailLink } from "@/lib/signed-link";
import { cleanEmail, unsubscribeEmail } from "@/features/marketing/server/subscribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RFC 8058 one-click unsubscribe: mail clients POST `List-Unsubscribe=One-Click` to the
 * `List-Unsubscribe` URL. A GET (someone opening the URL) goes to the confirmation page instead.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const email = cleanEmail(url.searchParams.get("e"));
  const signature = url.searchParams.get("s") ?? "";
  if (!email || !isAdminConfigured() || !verifyEmailLink("unsubscribe", email, signature)) {
    return NextResponse.json({ error: "Invalid link" }, { status: 400 });
  }
  try {
    await unsubscribeEmail(email, "unsubscribe", url.searchParams.get("c"));
  } catch (err) {
    console.error("[email] one-click unsubscribe failed", err);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export function GET(request: Request) {
  const url = new URL(request.url);
  url.pathname = "/unsubscribe";
  return NextResponse.redirect(url, 303);
}
