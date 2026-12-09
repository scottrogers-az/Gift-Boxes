"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, ChevronUp, Circle, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { SetupGuide as SetupGuideData } from "@/features/admin/server/home";
import { setSetupGuideDismissedAction } from "@/features/admin/server/actions";

export function SetupGuide({ guide }: { guide: SetupGuideData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [collapsed, setCollapsed] = useState(false);
  const [openId, setOpenId] = useState(() => guide.tasks.find((t) => !t.done)?.id ?? null);
  const total = guide.tasks.length;

  function setDismissed(dismissed: boolean) {
    startTransition(async () => {
      const result = await setSetupGuideDismissedAction(dismissed);
      if (result.ok) router.refresh();
    });
  }

  if (guide.dismissed) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          Setup guide hidden ({guide.completed} of {total} tasks complete).
        </span>
        <button type="button" className="underline" disabled={pending} onClick={() => setDismissed(false)}>
          Show setup guide
        </button>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl bg-card shadow-[0_1px_0_0_rgba(0,0,0,0.05)] ring-1 ring-black/[0.08] dark:ring-white/10">
      <header className="flex items-start gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Setup guide</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Use this personalized guide to get your store up and running.</p>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {guide.completed} of {total} tasks complete
            </span>
            <span className="h-1.5 w-32 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" aria-hidden>
              <span
                className="block h-full rounded-full bg-neutral-900 transition-all dark:bg-white"
                style={{ width: `${(guide.completed / total) * 100}%` }}
              />
            </span>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Setup guide options" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setDismissed(true)}>Dismiss guide</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={collapsed ? "Expand setup guide" : "Collapse setup guide"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? <ChevronDown /> : <ChevronUp />}
        </Button>
      </header>

      {!collapsed && (
        <ol className="space-y-0.5 px-2 pb-2">
          {guide.tasks.map((task) => {
            const open = openId === task.id;
            return (
              <li key={task.id} className={cn("rounded-lg", open && "bg-neutral-50 dark:bg-neutral-900")}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : task.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  {task.done ? (
                    <CheckCircle2 className="size-5 shrink-0 fill-neutral-900 text-white dark:fill-white dark:text-neutral-900" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-neutral-400" strokeDasharray="3 2" />
                  )}
                  <span className={cn("font-medium", task.done && "text-muted-foreground")}>{task.title}</span>
                  <span className="sr-only">{task.done ? "(complete)" : "(to do)"}</span>
                </button>
                {open && (
                  <div className="pr-3 pb-3 pl-10">
                    <p className="text-[13px] text-muted-foreground">{task.description}</p>
                    <Button
                      size="sm"
                      variant={task.done ? "outline" : "default"}
                      className="mt-3"
                      render={<Link href={task.href} />}
                      nativeButton={false}
                    >
                      {task.cta}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
