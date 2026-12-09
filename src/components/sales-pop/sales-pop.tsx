"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { ShoppingBag, X } from "lucide-react";
import { getSalesPopFeed } from "@/lib/firestore/sales-pop-feed";
import { getSalesPopSettings, type SalesPopSettings } from "@/lib/firestore/settings";
import type { SalesPopEntry } from "@/features/orders/sales-pop";
import { getDemoSalesPopAction } from "@/features/orders/server/sales-pop-demo";
import { cn } from "@/lib/utils";

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function SalesPop() {
  const [entries, setEntries] = useState<SalesPopEntry[]>([]);
  const [settings, setSettings] = useState<SalesPopSettings | null>(null);
  const [index, setIndex] = useState(0);
  const [show, setShow] = useState(false);
  const [exiting, setExiting] = useState(false);
  const countRef = useRef(0);
  countRef.current = entries.length;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await getSalesPopSettings();
      if (!s.enabled) return;
      const [feed, demo] = await Promise.all([
        getSalesPopFeed(10).catch(() => [] as SalesPopEntry[]),
        s.demoSales ? getDemoSalesPopAction().catch(() => [] as SalesPopEntry[]) : Promise.resolve([] as SalesPopEntry[]),
      ]);
      // Demo sales mix in with real ones, newest first, exactly as a real feed would show.
      const merged = [...feed, ...demo].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      if (cancelled || merged.length === 0) return;
      setEntries(merged);
      setSettings(s);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (entries.length === 0 || !settings) return;
    const displayMs = settings.displaySeconds * 1000;
    const delayMs = settings.delaySeconds * 1000;
    let timeout: ReturnType<typeof setTimeout>;

    function showNext() {
      setShow(true);
      setExiting(false);
      timeout = setTimeout(hide, displayMs);
    }

    function hide() {
      setExiting(true);
      timeout = setTimeout(() => {
        setShow(false);
        setExiting(false);
        setIndex((prev) => (prev + 1) % countRef.current);
        timeout = setTimeout(showNext, delayMs);
      }, 400);
    }

    timeout = setTimeout(showNext, delayMs);
    return () => clearTimeout(timeout);
  }, [entries.length, settings]);

  function dismiss() {
    setExiting(true);
    setTimeout(() => {
      setShow(false);
      setExiting(false);
      setIndex((prev) => (prev + 1) % countRef.current);
    }, 400);
  }

  const entry = entries[index];
  if (!show || !entry) return null;

  return (
    <div
      className={cn(
        "fixed bottom-[calc(var(--sticky-cart-offset,0px)+1rem)] left-4 z-40 w-[320px] overflow-hidden rounded-lg border bg-background shadow-lg",
        exiting
          ? "animate-out slide-out-to-left fade-out duration-300 fill-mode-forwards"
          : "animate-in slide-in-from-left fade-in duration-500",
      )}
    >
      <div className="flex items-start gap-3 p-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
          {entry.productImage ? (
            <Image {...imageProps(entry.productImage)} alt={entry.productTitle} fill className="object-contain p-1" sizes="48px" />
          ) : (
            <div className="flex h-full items-center justify-center">
              <ShoppingBag className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-tight font-semibold">{entry.buyer}</p>
          <p className="text-xs text-muted-foreground">
            purchased <span className="font-medium text-foreground">{entry.productTitle}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {entry.city ? `${entry.city} · ` : ""}
            {timeAgo(entry.createdAt)}
          </p>
        </div>
        <button
          onClick={dismiss}
          className="shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
