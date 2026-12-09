import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import { isAutomationType } from "@/features/email/automations";
import { AUTOMATION_SEND_PATH, sendAutomationEmail } from "@/features/email/server/automations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** QStash: sends one automation email when its delay is up. A 5xx makes QStash retry. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!isAdminConfigured() || !(await verifyQStashRequest(request, rawBody, AUTOMATION_SEND_PATH))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let body: { type?: unknown; sendId?: unknown };
  try {
    body = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!isAutomationType(body.type) || typeof body.sendId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(body.sendId)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  try {
    if ((await sendAutomationEmail(body.type, body.sendId)) === "busy") {
      return NextResponse.json({ error: "Another attempt is in progress" }, { status: 503 });
    }
  } catch (err) {
    console.error("[automation] send failed", body.type, body.sendId, err);
    return NextResponse.json({ error: "Try again" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
