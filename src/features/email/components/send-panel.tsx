"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SEGMENT_FIELDS, SEGMENT_TEMPLATES, type CustomerSegment, type SegmentFilter } from "@/features/email/segments";
import { QSTASH_REQUIRED_ABOVE } from "@/features/email/limits";
import type { CampaignStats, CampaignStatus } from "@/features/email/types";
import {
  audienceCountAction,
  campaignProgressAction,
  cancelCampaignAction,
  deleteSegmentAction,
  resumeCampaignAction,
  saveSegmentAction,
  sendCampaignAction,
} from "@/features/email/server/send-actions";

const selectClass = "h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm";

export function SendPanel({
  campaignId,
  segments: initialSegments,
  qstashVerified,
  blocked,
  largestPreviousSend,
}: {
  campaignId: string;
  segments: CustomerSegment[];
  qstashVerified: boolean;
  blocked: boolean;
  /** Recipients of the biggest campaign sent so far, for the warm-up hint. */
  largestPreviousSend: number;
}) {
  const router = useRouter();
  const [segments, setSegments] = useState(initialSegments);
  const [audience, setAudience] = useState<string>("all");
  const [count, setCount] = useState<number | null>(null);
  const [schedule, setSchedule] = useState(false);
  const [when, setWhen] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [segmentOpen, setSegmentOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    setCount(null);
    const input = audience === "all" ? { kind: "all" as const } : { kind: "segment" as const, segmentId: audience };
    audienceCountAction(input).then((res) => {
      if (!cancelled) setCount(res.ok ? res.count : 0);
    });
    return () => {
      cancelled = true;
    };
  }, [audience]);

  const needsQStash = (schedule || (count ?? 0) > QSTASH_REQUIRED_ABOVE) && !qstashVerified;
  // Shopify's warm-up advice: raise volume gradually (20–30% a week) so mailbox providers learn to trust the sender.
  const bigJump = count !== null && (largestPreviousSend > 0 ? count > largestPreviousSend * 2 : count > 2000);
  const audienceName = audience === "all" ? "all subscribers" : segments.find((s) => s.id === audience)?.name ?? "segment";

  function send() {
    setError("");
    startTransition(async () => {
      const input = audience === "all" ? { kind: "all" as const } : { kind: "segment" as const, segmentId: audience };
      const res = await sendCampaignAction(campaignId, input, schedule && when ? new Date(when).toISOString() : null);
      setConfirming(false);
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  }

  return (
    <AdminCard title="Send">
      <div className="space-y-4 text-sm">
        <div className="space-y-1.5">
          <Label htmlFor="audience" className="text-[13px]">To</Label>
          <div className="flex gap-2">
            <select id="audience" value={audience} onChange={(e) => setAudience(e.target.value)} className={selectClass}>
              <option value="all">All subscribers</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <Button variant="outline" size="icon" aria-label="New segment" onClick={() => setSegmentOpen(true)}>
              <Plus className="size-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {count === null ? "Counting…" : `${count} subscriber${count === 1 ? "" : "s"}`}
            {audience !== "all" && (
              <>
                {" · "}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() =>
                    startTransition(async () => {
                      await deleteSegmentAction(audience);
                      setSegments((list) => list.filter((s) => s.id !== audience));
                      setAudience("all");
                    })
                  }
                >
                  Delete segment
                </button>
              </>
            )}
          </p>
        </div>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />
          Schedule for later
        </label>
        {schedule && <Input type="datetime-local" aria-label="Send time" value={when} onChange={(e) => setWhen(e.target.value)} />}

        {needsQStash && (
          <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {schedule ? "Scheduling" : `Sending to more than ${QSTASH_REQUIRED_ABOVE} people`} needs QStash to send reliably.{" "}
            <Link href="/admin/settings/background-jobs" className="font-medium underline">
              Set up background jobs
            </Link>
          </p>
        )}
        {bigJump && (
          <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
            {largestPreviousSend > 0
              ? `This is more than twice your biggest send so far (${largestPreviousSend}).`
              : "This is a big first send."}{" "}
            Mailbox providers trust senders who grow gradually: consider a segment of your most engaged customers first, and
            increase by 20–30% a week.
          </p>
        )}
        {error && <p className="text-destructive">{error}</p>}

        <Button
          className="w-full"
          disabled={blocked || pending || !count || needsQStash || (schedule && !when)}
          onClick={() => setConfirming(true)}
        >
          {schedule ? "Schedule" : "Send now"}
        </Button>
        {blocked && <p className="text-xs text-muted-foreground">Fix the items in &quot;Before you send&quot; first.</p>}
      </div>

      <Dialog open={confirming} onOpenChange={(next) => !pending && setConfirming(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{schedule ? "Schedule this email?" : "Send this email now?"}</DialogTitle>
            <DialogDescription>
              It goes to {count} subscriber{count === 1 ? "" : "s"} in {audienceName}
              {schedule && when ? ` on ${new Date(when).toLocaleString()}` : ""}. You can&apos;t edit it after this.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button disabled={pending} onClick={send}>
              {pending ? "Starting…" : schedule ? "Schedule" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SegmentDialog
        open={segmentOpen}
        onOpenChange={setSegmentOpen}
        onSaved={(segment) => {
          setSegments((list) => [...list, segment].sort((a, b) => a.name.localeCompare(b.name)));
          setAudience(segment.id);
        }}
      />
    </AdminCard>
  );
}

function SegmentDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (segment: CustomerSegment) => void;
}) {
  const [name, setName] = useState("");
  const [match, setMatch] = useState<"all" | "any">("all");
  const [filters, setFilters] = useState<SegmentFilter[]>([{ field: "orders_count", op: "gte", value: "1" }]);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(() => {
      audienceCountAction({ kind: "draft", segment: { name, match, filters } }).then((res) => {
        if (!cancelled) setCount(res.ok ? res.count : null);
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, name, match, filters]);

  function update(i: number, patch: Partial<SegmentFilter>) {
    setFilters((list) => list.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New segment</DialogTitle>
          <DialogDescription>Only subscribed customers are ever included.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            {SEGMENT_TEMPLATES.map((t) => (
              <Button
                key={t.name}
                variant="outline"
                size="sm"
                onClick={() => {
                  setName(t.name);
                  setMatch(t.match);
                  setFilters(t.filters);
                }}
              >
                {t.name}
              </Button>
            ))}
          </div>
          <Input aria-label="Segment name" placeholder="Segment name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <div className="flex items-center gap-2">
            Customers matching
            <select aria-label="Match" value={match} onChange={(e) => setMatch(e.target.value as "all" | "any")} className="h-8 rounded-lg border border-input bg-transparent px-2">
              <option value="all">all</option>
              <option value="any">any</option>
            </select>
            of these:
          </div>
          {filters.map((f, i) => {
            const field = SEGMENT_FIELDS.find((d) => d.value === f.field) ?? SEGMENT_FIELDS[0];
            return (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
                <select
                  aria-label="Field"
                  value={f.field}
                  onChange={(e) => {
                    const next = SEGMENT_FIELDS.find((d) => d.value === e.target.value) ?? SEGMENT_FIELDS[0];
                    update(i, { field: next.value, op: next.ops[0].value, value: "" });
                  }}
                  className={selectClass}
                >
                  {SEGMENT_FIELDS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select aria-label="Condition" value={f.op} onChange={(e) => update(i, { op: e.target.value as SegmentFilter["op"] })} className={selectClass}>
                  {field.ops.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <Input aria-label="Value" placeholder={field.hint} value={f.value} onChange={(e) => update(i, { value: e.target.value })} />
                <Button variant="ghost" size="icon" aria-label="Remove condition" onClick={() => setFilters((list) => list.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            );
          })}
          {filters.length < 10 && (
            <Button variant="outline" size="sm" onClick={() => setFilters((list) => [...list, { field: "tags", op: "has_any", value: "" }])}>
              Add condition
            </Button>
          )}
          <p className="text-muted-foreground">{count === null ? "Counting…" : `${count} subscriber${count === 1 ? "" : "s"} match`}</p>
          {error && <p className="text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button
            disabled={pending || !name.trim()}
            onClick={() =>
              startTransition(async () => {
                const res = await saveSegmentAction(null, { name, match, filters });
                if (!res.ok) return setError(res.error);
                onSaved(res.segment);
                onOpenChange(false);
              })
            }
          >
            Save segment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SendProgress({
  campaignId,
  status: initialStatus,
  stats: initialStats,
  scheduledAt,
  audienceName,
  inline,
}: {
  campaignId: string;
  status: CampaignStatus;
  stats: CampaignStats;
  scheduledAt: string | null;
  audienceName: string;
  inline: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [stats, setStats] = useState(initialStats);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isInline, setIsInline] = useState(inline);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (status !== "sending" && status !== "scheduled") return;
    const t = setInterval(async () => {
      const res = await campaignProgressAction(campaignId);
      if (!res.ok) return;
      setStatus(res.status);
      setStats(res.stats);
      setLastError(res.lastError);
      setIsInline(res.inline);
      if (res.status !== "sending" && res.status !== "scheduled") router.refresh();
    }, 3000);
    return () => clearInterval(t);
  }, [campaignId, status, router]);

  const done = stats.sent + stats.failed;
  const percent = stats.recipients ? Math.round((done / stats.recipients) * 100) : 0;

  return (
    <AdminCard title="Delivery">
      <div className="space-y-3 text-sm">
        <p>
          To <span className="font-medium">{audienceName}</span>
          {status === "scheduled" && scheduledAt && Date.parse(scheduledAt) > Date.now() + 60_000 && (
            <> · scheduled for {new Date(scheduledAt).toLocaleString()}</>
          )}
          {status === "scheduled" && scheduledAt && Date.parse(scheduledAt) <= Date.now() + 60_000 && <> · starting…</>}
        </p>
        {status !== "scheduled" && (
          <>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-foreground transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-muted-foreground">
              {stats.sent} sent{stats.failed ? `, ${stats.failed} failed` : ""} of {stats.recipients}
            </p>
          </>
        )}
        {lastError && <p className="text-xs text-destructive">{lastError}</p>}
        <div className="flex flex-wrap gap-2">
          {(status === "scheduled" || status === "sending") && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await cancelCampaignAction(campaignId);
                  router.refresh();
                })
              }
            >
              {status === "scheduled" ? "Unschedule" : "Cancel delivery"}
            </Button>
          )}
          {(status === "sending" || status === "scheduled") && isInline && (
            <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => void (await resumeCampaignAction(campaignId)))}>
              Resume
            </Button>
          )}
        </div>
      </div>
    </AdminCard>
  );
}
