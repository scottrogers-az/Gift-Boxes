import { NextResponse } from "next/server";
import { isTwilioConfigured } from "@/lib/twilio/client";
import {
  getOptedInPhones,
  sendPromoToOptedIn,
} from "@/lib/twilio/send-promo";
import { authorizeApiRequest } from "@/features/staff/server/access";

/** GET — returns the count of opted-in recipients so admin can preview before sending. */
export async function GET(request: Request) {
  const gate = await authorizeApiRequest(request, "marketing");
  if (!gate.ok) return gate.response;

  if (!isTwilioConfigured()) {
    return NextResponse.json({
      configured: false,
      count: 0,
    });
  }

  try {
    const phones = await getOptedInPhones();
    return NextResponse.json({ configured: true, count: phones.length });
  } catch (err) {
    console.error("Failed to list opted-in phones:", err);
    return NextResponse.json(
      { error: "Failed to query users" },
      { status: 500 },
    );
  }
}

/** POST — sends a promo message to every opted-in recipient. */
export async function POST(request: Request) {
  const gate = await authorizeApiRequest(request, "marketing");
  if (!gate.ok) return gate.response;

  const body = await request.json().catch(() => ({}));
  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (!message) {
    return NextResponse.json(
      { error: "Message is required" },
      { status: 400 },
    );
  }
  if (message.length > 1600) {
    return NextResponse.json(
      { error: "Message too long (max 1600 characters)" },
      { status: 400 },
    );
  }

  const result = await sendPromoToOptedIn(message);
  return NextResponse.json(result);
}
