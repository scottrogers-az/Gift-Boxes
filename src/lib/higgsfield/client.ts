import "server-only";

const BASE_URL = "https://api.higgsfield.ai";
const TIMEOUT_MS = 20_000;

export function isHiggsfieldConfigured(): boolean {
  return Boolean(process.env.HIGGSFIELD_API_KEY_ID && process.env.HIGGSFIELD_API_KEY_SECRET);
}

export class HiggsfieldError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

export type HiggsfieldStatus = "queued" | "in_progress" | "completed" | "failed" | "nsfw" | "canceled";

export interface HiggsfieldRequest {
  status: HiggsfieldStatus;
  requestId: string;
  images: string[];
  error: string | null;
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const id = process.env.HIGGSFIELD_API_KEY_ID;
  const secret = process.env.HIGGSFIELD_API_KEY_SECRET;
  if (!id || !secret) throw new HiggsfieldError("Higgsfield isn't configured.", null);
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { Authorization: `Key ${id}:${secret}`, "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new HiggsfieldError("Couldn't reach Higgsfield. Try again.", null);
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const detail = (json as { detail?: unknown } | null)?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : typeof (detail as { message?: unknown } | undefined)?.message === "string"
          ? (detail as { message: string }).message
          : `Higgsfield returned ${res.status}.`;
    throw new HiggsfieldError(message, res.status);
  }
  return json as T;
}

function toRequest(raw: unknown): HiggsfieldRequest {
  const r = (raw ?? {}) as { status?: string; request_id?: string; images?: { url?: string }[]; error?: unknown };
  const known: HiggsfieldStatus[] = ["queued", "in_progress", "completed", "failed", "nsfw", "canceled"];
  return {
    status: known.includes(r.status as HiggsfieldStatus) ? (r.status as HiggsfieldStatus) : "in_progress",
    requestId: r.request_id ?? "",
    images: (r.images ?? []).map((i) => i.url).filter((u): u is string => typeof u === "string" && u.startsWith("https://")),
    error: typeof r.error === "string" ? r.error : null,
  };
}

/** Price in USD for these exact parameters (Higgsfield's estimate endpoint). */
export async function estimateCost(endpoint: string, input: Record<string, unknown>): Promise<number> {
  const res = await call<unknown>("POST", `/estimate/${endpoint}`, input);
  const usd = readPrice(res);
  if (usd !== null) return usd;
  // The documented reply is {"usd": "0.094"}; if an account answers differently, budget with a
  // cautious stand-in rather than blocking generation, and log the reply so the format can be added.
  const fallback = fallbackPrice(endpoint, input);
  console.warn(`[higgsfield] no price in the estimate reply, budgeting $${fallback.toFixed(2)}`, JSON.stringify(res).slice(0, 300));
  return fallback;
}

function readPrice(value: unknown): number | null {
  const r = (value ?? {}) as Record<string, unknown>;
  for (const candidate of [r.usd, r.price, r.cost, r.amount, r.estimated_cost, r.total, r.price_usd, r.cost_usd]) {
    const n = typeof candidate === "string" || typeof candidate === "number" ? Number(candidate) : NaN;
    if (Number.isFinite(n) && n >= 0) return n;
  }
  for (const nested of [r.estimate, r.data, r.result]) {
    if (nested && typeof nested === "object") {
      const n = readPrice(nested);
      if (n !== null) return n;
    }
  }
  return null;
}

// Above the documented per-image prices, so the budget errs on the safe side.
function fallbackPrice(endpoint: string, input: Record<string, unknown>): number {
  const images = Math.max(1, Number(input.batch_size) || 1);
  return endpoint.includes("ads-studio") ? 0.15 * images : 0.3;
}

/** Queues a generation. Retrying with the same idempotency key returns the same request instead of a new one. */
export async function submitGeneration(endpoint: string, input: Record<string, unknown>, idempotencyKey: string): Promise<HiggsfieldRequest> {
  return toRequest(await call("POST", `/${endpoint}`, input, { "Idempotency-Key": idempotencyKey }));
}

export async function getGeneration(requestId: string): Promise<HiggsfieldRequest> {
  if (!/^[\w-]{1,80}$/.test(requestId)) throw new HiggsfieldError("Unknown request.", 400);
  return toRequest(await call("GET", `/requests/${requestId}/status`));
}

/** Deletes Higgsfield's copy once we've stored the images (best effort). */
export async function deleteGeneration(requestId: string): Promise<void> {
  if (!/^[\w-]{1,80}$/.test(requestId)) return;
  await call("DELETE", `/requests/${requestId}`).catch(() => {});
}
