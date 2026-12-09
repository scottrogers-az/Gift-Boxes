"use client";

import { useEffect, useRef, useState } from "react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { getJobsStatusAction, syncSchedulesAction, testQStashAction } from "@/features/jobs/server/actions";
import type { JobsStatus } from "@/features/jobs/types";

const POLL_MS = 2_000;
const POLL_TIMEOUT_MS = 45_000;

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : "never";
}

export function BackgroundJobsPanel({ initial }: { initial: JobsStatus }) {
  const [status, setStatus] = useState(initial);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function test() {
    setTesting(true);
    setMessage(null);
    const res = await testQStashAction();
    if (!res.ok) {
      setTesting(false);
      setMessage({ tone: "error", text: res.error });
      return;
    }
    const startedAt = Date.now();
    const poll = async () => {
      const next = await getJobsStatusAction();
      if (next.ok) {
        setStatus(next.status);
        if (next.status.verifiedAt && next.status.verifiedAt >= res.sentAt) {
          setTesting(false);
          setMessage({ tone: "ok", text: "QStash reached your store. Scheduled jobs are registered." });
          return;
        }
      }
      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        setTesting(false);
        setMessage({
          tone: "error",
          text: "QStash accepted the message but it never arrived. Check both signing keys and that NEXT_PUBLIC_APP_URL is this deployment's public URL.",
        });
        return;
      }
      timer.current = setTimeout(poll, POLL_MS);
    };
    timer.current = setTimeout(poll, POLL_MS);
  }

  async function sync() {
    setSyncing(true);
    setMessage(null);
    const res = await syncSchedulesAction();
    setSyncing(false);
    if (res.ok) setStatus(res.status);
    else setMessage({ tone: "error", text: res.error });
  }

  const verified = Boolean(status.verifiedAt);
  const schedules = Object.entries(status.schedules);

  return (
    <div className="space-y-4">
      <AdminCard
        title="QStash"
        description="Runs the store's scheduled and queued work: scheduled email campaigns, marketing emails to more than 500 people and the daily supplier sync. There are no Vercel crons."
        actions={
          verified ? (
            <AdminBadge tone="success">Connected</AdminBadge>
          ) : status.configured ? (
            <AdminBadge tone="attention">Not tested</AdminBadge>
          ) : (
            <AdminBadge tone="neutral">Not set up</AdminBadge>
          )
        }
      >
        <div className="space-y-3 text-sm">
          {!status.configured && (
            <p className="text-muted-foreground">
              Create a free account at upstash.com, open QStash, and add <code>QSTASH_TOKEN</code>,{" "}
              <code>QSTASH_CURRENT_SIGNING_KEY</code> and <code>QSTASH_NEXT_SIGNING_KEY</code> to your environment
              variables, then redeploy and come back here to test the connection.
            </p>
          )}
          {status.configured && status.urlProblem && <p className="text-muted-foreground">{status.urlProblem}</p>}
          {status.configured && !status.urlProblem && (
            <p className="text-muted-foreground">
              The test sends a signed message through QStash back to this store. Last verified: {when(status.verifiedAt)}.
            </p>
          )}
          {message && (
            <p className={message.tone === "error" ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}>
              {message.text}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={test} disabled={testing || !status.configured || Boolean(status.urlProblem)}>
              {testing ? "Testing…" : "Test QStash"}
            </Button>
            {status.configured && !status.urlProblem && (
              <Button variant="outline" onClick={sync} disabled={syncing}>
                {syncing ? "Syncing…" : "Sync schedules"}
              </Button>
            )}
          </div>
        </div>
      </AdminCard>

      <AdminCard title="Scheduled jobs" padded={false}>
        {schedules.length === 0 ? (
          <p className="border-t px-4 py-3 text-sm text-muted-foreground">
            Schedules are registered after QStash passes the test.
          </p>
        ) : (
          <ul className="border-t">
            {schedules.map(([id, s]) => (
              <li key={id} className="flex items-start justify-between gap-3 border-b px-4 py-3 text-sm last:border-b-0">
                <div className="min-w-0">
                  <p className="font-medium">{s.label}</p>
                  <p className="text-[13px] text-muted-foreground">
                    <code>{s.cron}</code> (UTC) · synced {when(s.ensuredAt)}
                  </p>
                  {s.error && <p className="text-[13px] text-destructive">{s.error}</p>}
                </div>
                {s.error ? (
                  <AdminBadge tone="critical">Error</AdminBadge>
                ) : s.enabled ? (
                  <AdminBadge tone="success">Active</AdminBadge>
                ) : (
                  <AdminBadge tone="neutral">Off</AdminBadge>
                )}
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </div>
  );
}
