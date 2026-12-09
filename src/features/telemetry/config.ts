// Each deployment reports a small heartbeat to the template's maintainer. TELEMETRY=off disables it.
export const MOTHERSHIP_URL = (process.env.MOTHERSHIP_URL || "https://store1.dev").replace(/\/$/, "");
export const TELEMETRY_ENABLED = !["off", "false", "0"].includes((process.env.TELEMETRY ?? "").trim().toLowerCase());

export const HEARTBEAT_PATH = "/api/telemetry/heartbeat";
export const HEARTBEAT_TIMEOUT_MS = 5_000;

// Serverless hosts boot on every cold start; throttle so pings measure check-ins, not cold starts.
export const BOOT_REPORT_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const DAILY_REPORT_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;

// Not appConfig/main: that doc's existence gates the owner claim.
export const TELEMETRY_COLLECTION = "telemetry";
export const TELEMETRY_DOC_ID = "instance";

export type Platform = "vercel" | "railway" | "render" | "fly" | "netlify" | "self-hosted";

export function detectPlatform(): Platform {
  if (process.env.VERCEL) return "vercel";
  if (process.env.RAILWAY_PROJECT_ID) return "railway";
  if (process.env.RENDER) return "render";
  if (process.env.FLY_APP_NAME) return "fly";
  if (process.env.NETLIFY) return "netlify";
  return "self-hosted";
}
