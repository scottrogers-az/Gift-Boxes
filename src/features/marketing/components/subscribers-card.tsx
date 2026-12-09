"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { listSubscribersAction, type Subscriber } from "@/features/marketing/server/subscribers";

const PAGE = 50;

function csvCell(value: string): string {
  // A leading =, +, -, @, tab or CR would run as a formula in spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function downloadCsv(rows: Subscriber[]) {
  const csv = ["Email,Source,Subscribed at", ...rows.map((s) => [s.email, s.source, s.createdAt ?? ""].map(csvCell).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `subscribers_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function SubscribersCard({ timeZone }: { timeZone: string }) {
  const [subscribers, setSubscribers] = useState<Subscriber[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let active = true;
    listSubscribersAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setSubscribers(result.subscribers);
        setTruncated(result.truncated);
      } else {
        setError(result.error);
        setSubscribers([]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (subscribers ?? []).filter((s) => !q || s.email.toLowerCase().includes(q) || s.source.toLowerCase().includes(q));
  }, [subscribers, query]);

  return (
    <AdminCard
      title="Newsletter subscribers"
      description={
        subscribers === null
          ? "Email sign-ups from your storefront's newsletter form."
          : `${subscribers.length}${truncated ? "+" : ""} subscriber${subscribers.length === 1 ? "" : "s"} from your storefront's newsletter form.`
      }
      actions={
        <Button size="sm" variant="outline" disabled={!visible.length} onClick={() => downloadCsv(visible)}>
          <Download />
          Export CSV
        </Button>
      }
      padded={false}
    >
      <div className="border-t px-4 py-2">
        <label className="relative block">
          <span className="sr-only">Search subscribers</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search subscribers"
            className="h-8 w-full rounded-lg border bg-background pr-3 pl-8 text-sm focus:ring-2 focus:ring-ring/40 focus:outline-none"
          />
        </label>
      </div>
      {error && <p className="border-t px-4 py-3 text-sm text-destructive">{error}</p>}
      {subscribers === null ? (
        <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">Loading…</p>
      ) : visible.length === 0 ? (
        <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
          {subscribers.length === 0 ? "No one has subscribed yet." : "No subscribers match your search."}
        </p>
      ) : (
        <>
          <ul className="divide-y border-t">
            {visible.slice(0, shown).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{s.email}</span>
                {s.source && <span className="text-xs text-muted-foreground">{s.source}</span>}
                <span className="w-28 text-right text-xs text-muted-foreground">{formatDate(s.createdAt, timeZone)}</span>
              </li>
            ))}
          </ul>
          {visible.length > shown && (
            <div className="flex justify-center border-t py-2">
              <Button size="sm" variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}
    </AdminCard>
  );
}
