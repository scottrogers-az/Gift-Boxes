import "server-only";

import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { getOrCreateInstanceId } from "@/lib/instance";
import { getQStash, isQStashConfigured, publicAppUrl } from "@/lib/qstash/client";
import { readFulfillmentModel } from "@/features/fulfillment/server/settings";
import { isSupplierProvider } from "@/features/fulfillment/types";
import type { JobsStatus, ScheduleState } from "@/features/jobs/types";
import { REVIEW_REQUESTS_PATH } from "@/features/reviews/server/requests";
import {
  getBackInStockSettings,
  getReviewRequestSettings,
} from "@/features/not-plugins/server/settings";
import { BACK_IN_STOCK_PATH } from "@/features/not-plugins/server/back-in-stock";

interface ScheduledJob {
  id: string;
  label: string;
  path: string;
  cron: string;
  enabled: () => Promise<boolean>;
}

// Every recurring job the store runs. There are no Vercel crons: these are QStash schedules
// the app registers itself.
export const SCHEDULED_JOBS: ScheduledJob[] = [
  {
    id: "supplier-sync",
    label: "Supplier sync (stock, costs, missed tracking)",
    path: "/api/suppliers/sync",
    cron: "0 3 * * *",
    enabled: async () => isSupplierProvider(await readFulfillmentModel()),
  },
  {
    id: "review-requests",
    label: "Review requests (sends the ones that are due)",
    path: REVIEW_REQUESTS_PATH,
    cron: "0 * * * *",
    enabled: async () => (await getReviewRequestSettings()).enabled,
  },
  {
    id: "back-in-stock",
    label: "Back-in-stock alerts (emails shoppers when a variant is back)",
    path: BACK_IN_STOCK_PATH,
    cron: "30 * * * *",
    enabled: async () => (await getBackInStockSettings()).enabled,
  },
];

export const PING_PATH = "/api/jobs/ping";

export const LOCAL_URL_PROBLEM =
  "QStash can only reach a deployed https URL. Set NEXT_PUBLIC_APP_URL to your live domain.";

export function jobsRef() {
  return getAdminDb().collection("appConfig").doc("jobs");
}

function isoOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export async function getJobsStatus(): Promise<JobsStatus> {
  const configured = isQStashConfigured();
  const urlProblem = (await publicAppUrl()) ? null : LOCAL_URL_PROBLEM;
  const empty: JobsStatus = { configured, urlProblem, verifiedAt: null, pingSentAt: null, lastEnsuredAt: null, schedules: {} };
  if (!isAdminConfigured()) return empty;
  const data = (await jobsRef().get()).data() ?? {};
  return {
    ...empty,
    verifiedAt: isoOrNull(data.verifiedAt),
    pingSentAt: isoOrNull(data.ping?.sentAt),
    lastEnsuredAt: isoOrNull(data.lastEnsuredAt),
    schedules: (data.schedules as Record<string, ScheduleState> | undefined) ?? {},
  };
}

/** True once a test message has made the round trip through QStash to this deployment. */
export async function isQStashVerified(): Promise<boolean> {
  if (!isQStashConfigured() || !isAdminConfigured()) return false;
  return Boolean((await jobsRef().get()).get("verifiedAt"));
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message.slice(0, 300) : "Unknown error";
}

/**
 * Brings QStash in line with SCHEDULED_JOBS: creates or updates enabled jobs (fixed schedule ids
 * per deployment, so re-running updates in place and stores sharing an Upstash account never
 * collide), deletes disabled ones and this deployment's schedules for jobs no longer listed.
 * Never throws; the outcome is saved for the settings page. Pass `appUrl` when calling from
 * `after()` in a Server Component, where request headers aren't available.
 */
export async function ensureQStashSchedules(appUrlInput?: string | null): Promise<JobsStatus> {
  const client = getQStash();
  const appUrl = appUrlInput === undefined ? await publicAppUrl() : appUrlInput;
  if (!client || !isQStashConfigured() || !appUrl || !isAdminConfigured()) return getJobsStatus();

  const now = new Date().toISOString();
  const schedules: Record<string, ScheduleState> = {};
  try {
    const { instanceId } = await getOrCreateInstanceId();
    const prefix = `store-${instanceId}-`;
    const known = new Set(SCHEDULED_JOBS.map((j) => `${prefix}${j.id}`));
    const stale = (await client.schedules.list()).filter((s) => s.scheduleId.startsWith(prefix) && !known.has(s.scheduleId));
    await Promise.all(stale.map((s) => client.schedules.delete(s.scheduleId).catch(() => {})));
    for (const job of SCHEDULED_JOBS) {
      const scheduleId = `${prefix}${job.id}`;
      const state: ScheduleState = { label: job.label, cron: job.cron, enabled: false, ensuredAt: now, error: null };
      try {
        state.enabled = await job.enabled();
        if (state.enabled) {
          await client.schedules.create({
            scheduleId,
            destination: `${appUrl}${job.path}`,
            cron: job.cron,
            method: "POST",
            retries: 2,
            label: job.id,
          });
        } else {
          await client.schedules.delete(scheduleId).catch(() => {});
        }
      } catch (err) {
        state.error = errorMessage(err);
        console.error(`[jobs] couldn't sync schedule ${job.id}`, err);
      }
      schedules[job.id] = state;
    }
    await jobsRef().set({ schedules, lastEnsuredAt: now }, { mergeFields: ["schedules", "lastEnsuredAt"] });
  } catch (err) {
    console.error("[jobs] schedule sync failed", err);
  }
  return getJobsStatus();
}

const DAY_MS = 24 * 60 * 60 * 1000;
let lastDailyCheck = 0;

/** Self-heal from admin page loads: at most once a day, and only after QStash is verified. */
export async function ensureQStashSchedulesDaily(appUrl: string | null): Promise<void> {
  const now = Date.now();
  if (now - lastDailyCheck < 60 * 60 * 1000) return;
  lastDailyCheck = now;
  try {
    if (!(await isQStashVerified())) return;
    const last = Date.parse(isoOrNull((await jobsRef().get()).get("lastEnsuredAt")) ?? "");
    if (Number.isFinite(last) && now - last < DAY_MS) return;
    await ensureQStashSchedules(appUrl);
  } catch (err) {
    console.warn("[jobs] daily schedule check failed", err);
  }
}
