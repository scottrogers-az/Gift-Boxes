import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { verifyQStashRequest } from "@/lib/qstash/client";
import {
  BACK_IN_STOCK_PATH,
  sendBackInStockAlerts,
} from "@/features/not-plugins/server/back-in-stock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET_MS = 240_000;

/** Hourly QStash schedule (SCHEDULED_JOBS "back-in-stock"): emails shoppers whose variant is back. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (
    !isAdminConfigured() ||
    !(await verifyQStashRequest(request, rawBody, BACK_IN_STOCK_PATH))
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    return NextResponse.json(
      await sendBackInStockAlerts(Date.now() + BUDGET_MS)
    );
  } catch (err) {
    console.error("[back-in-stock] alert run failed", err);
    return NextResponse.json({ error: "Run failed" }, { status: 500 });
  }
}
