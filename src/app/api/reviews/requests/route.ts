import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import {
  REVIEW_REQUESTS_PATH,
  sendDueReviewRequests,
} from "@/features/reviews/server/requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Leaves headroom under maxDuration; whatever is left goes out on the next hourly run.
const BUDGET_MS = 240_000;

/** Hourly QStash schedule (SCHEDULED_JOBS "review-requests"): sends review requests that are due. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (
    !isAdminConfigured() ||
    !(await verifyQStashRequest(request, rawBody, REVIEW_REQUESTS_PATH))
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    return NextResponse.json(
      await sendDueReviewRequests(Date.now() + BUDGET_MS)
    );
  } catch (err) {
    console.error("[reviews] review request run failed", err);
    return NextResponse.json({ error: "Run failed" }, { status: 500 });
  }
}
