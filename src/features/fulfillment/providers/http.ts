import "server-only";

import { SupplierApiError } from "./types";

const TIMEOUT_MS = 20_000;

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** Fetches JSON, retrying once after a 429 (both suppliers reject throttled calls without processing them). */
export async function fetchJson(
  supplier: string,
  url: string,
  init: RequestInit,
): Promise<{ status: number; body: unknown }> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      throw new SupplierApiError(`Couldn't reach ${supplier}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (res.status === 429 && attempt === 0) {
      const retryAfter = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 10 ? retryAfter * 1000 : 1500);
      continue;
    }
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }
}
