"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatCountdown } from "@/lib/countdown";

export interface Announcement {
  text: string;
  href: string;
  linkLabel: string;
}

export function AnnouncementBar({
  announcements,
  countdownEndsAt,
  rotateSeconds,
}: {
  announcements: Announcement[];
  countdownEndsAt: string;
  rotateSeconds: number;
}) {
  const [index, setIndex] = useState(0);
  const [countdown, setCountdown] = useState<string | null>(null);
  const count = announcements.length;

  useEffect(() => {
    if (count < 2 || rotateSeconds <= 0) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), rotateSeconds * 1000);
    return () => clearInterval(timer);
  }, [count, rotateSeconds]);

  useEffect(() => {
    const end = countdownEndsAt ? new Date(countdownEndsAt).getTime() : NaN;
    if (Number.isNaN(end)) {
      setCountdown(null);
      return;
    }
    const tick = () => setCountdown(formatCountdown(end - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [countdownEndsAt]);

  const current = announcements[index % Math.max(count, 1)];
  if (!current) return null;

  return (
    <div className="page-width flex h-10 items-center justify-center gap-3 text-[0.8rem] tracking-wide">
      {count > 1 && (
        <button type="button" onClick={() => setIndex((i) => (i - 1 + count) % count)} aria-label="Previous announcement" className="rounded-full p-1 opacity-70 hover:opacity-100">
          <ChevronLeft className="size-3.5" />
        </button>
      )}
      <p key={index} className="animate-in fade-in truncate text-center duration-500" aria-live="polite">
        {current.href ? (
          <Link href={current.href} className="underline-offset-4 hover:underline">
            {current.text}
            {current.linkLabel && <span className="ml-2 underline underline-offset-4">{current.linkLabel}</span>}
          </Link>
        ) : (
          current.text
        )}
        {countdown && <span className="ml-3 font-mono tabular-nums opacity-80">{countdown}</span>}
      </p>
      {count > 1 && (
        <button type="button" onClick={() => setIndex((i) => (i + 1) % count)} aria-label="Next announcement" className="rounded-full p-1 opacity-70 hover:opacity-100">
          <ChevronRight className="size-3.5" />
        </button>
      )}
    </div>
  );
}
