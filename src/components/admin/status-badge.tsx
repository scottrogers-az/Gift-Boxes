import { cn } from "@/lib/utils";

export type BadgeTone = "success" | "info" | "attention" | "warning" | "critical" | "neutral";

export type BadgeStatus =
  | "active"
  | "draft"
  | "archived"
  | "paid"
  | "pending"
  | "refunded"
  | "partially_refunded"
  | "fulfilled"
  | "unfulfilled"
  | "partially_fulfilled"
  | "authorized"
  | "partially_paid"
  | "voided"
  | "restocked"
  | "scheduled"
  | "expired";

const STATUS: Record<BadgeStatus, { label: string; tone: BadgeTone; dot?: "filled" | "empty" | "half" }> = {
  active: { label: "Active", tone: "success" },
  draft: { label: "Draft", tone: "info" },
  archived: { label: "Archived", tone: "neutral" },
  paid: { label: "Paid", tone: "neutral", dot: "filled" },
  pending: { label: "Payment pending", tone: "warning", dot: "empty" },
  refunded: { label: "Refunded", tone: "neutral", dot: "filled" },
  partially_refunded: { label: "Partially refunded", tone: "neutral", dot: "half" },
  fulfilled: { label: "Fulfilled", tone: "neutral", dot: "filled" },
  unfulfilled: { label: "Unfulfilled", tone: "attention", dot: "empty" },
  partially_fulfilled: { label: "Partially fulfilled", tone: "warning", dot: "half" },
  authorized: { label: "Authorized", tone: "warning", dot: "empty" },
  partially_paid: { label: "Partially paid", tone: "warning", dot: "half" },
  voided: { label: "Voided", tone: "neutral", dot: "empty" },
  restocked: { label: "Restocked", tone: "neutral", dot: "empty" },
  scheduled: { label: "Scheduled", tone: "info" },
  expired: { label: "Expired", tone: "neutral" },
};

const TONES: Record<BadgeTone, string> = {
  success: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  info: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  attention: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-200",
  warning: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  critical: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  neutral: "bg-neutral-200/70 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200",
};

function Dot({ kind }: { kind: "filled" | "empty" | "half" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 rounded-full border border-current",
        kind === "filled" && "bg-current",
        kind === "half" && "bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]",
      )}
    />
  );
}

interface BadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}

export function AdminBadge({ tone = "neutral", className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: BadgeStatus; className?: string }) {
  const { label, tone, dot } = STATUS[status];
  return (
    <AdminBadge tone={tone} className={className}>
      {dot && <Dot kind={dot} />}
      {label}
    </AdminBadge>
  );
}
