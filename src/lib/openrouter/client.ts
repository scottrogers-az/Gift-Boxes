import "server-only";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_WIZARD_MODEL = "anthropic/claude-opus-5.5";
const TIMEOUT_MS = 150_000;

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export function openRouterModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_WIZARD_MODEL;
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly status: number | null
  ) {
    super(message);
  }
}

export interface Completion {
  text: string;
  /** What OpenRouter charged, in USD (null if it didn't say). */
  costUsd: number | null;
}

/** One chat completion on the store's own OpenRouter account. */
export async function complete(input: {
  system: string;
  user: string;
  maxTokens: number;
}): Promise<Completion> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new OpenRouterError("OpenRouter isn't configured.", null);
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: openRouterModel(),
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        max_tokens: input.maxTokens,
        usage: { include: true },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new OpenRouterError(
      err instanceof Error && err.name === "TimeoutError"
        ? "The AI took too long to answer. Try again."
        : "Couldn't reach OpenRouter.",
      null
    );
  }
  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { cost?: number };
    error?: { message?: string };
  } | null;
  if (!res.ok) {
    const message =
      body?.error?.message ?? `OpenRouter answered ${res.status}.`;
    throw new OpenRouterError(
      res.status === 401
        ? "OpenRouter rejected the API key."
        : res.status === 402
          ? "Your OpenRouter account is out of credits."
          : message,
      res.status
    );
  }
  const text = body?.choices?.[0]?.message?.content ?? "";
  if (!text)
    throw new OpenRouterError(
      "The AI returned an empty answer. Try again.",
      null
    );
  const cost = Number(body?.usage?.cost);
  return { text, costUsd: Number.isFinite(cost) ? cost : null };
}
