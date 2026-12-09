export interface ScheduleState {
  label: string;
  cron: string;
  enabled: boolean;
  ensuredAt: string | null;
  error: string | null;
}

export interface JobsStatus {
  configured: boolean;
  /** Null when QStash can reach the app; otherwise why it can't. */
  urlProblem: string | null;
  verifiedAt: string | null;
  pingSentAt: string | null;
  lastEnsuredAt: string | null;
  schedules: Record<string, ScheduleState>;
}
