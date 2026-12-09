import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminPageProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Rendered beside the title, e.g. a status badge. */
  titleMetadata?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  primaryAction?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  /** "default" ~ Polaris page width, "narrow" for forms, "full" for resource lists. */
  width?: "default" | "narrow" | "full";
  className?: string;
  children: React.ReactNode;
}

const WIDTHS = {
  default: "max-w-[62rem]",
  narrow: "max-w-[41rem]",
  full: "max-w-none",
};

export function AdminPage({
  title,
  subtitle,
  titleMetadata,
  backHref,
  backLabel = "Back",
  primaryAction,
  secondaryActions,
  width = "default",
  className,
  children,
}: AdminPageProps) {
  return (
    <div className={cn("mx-auto w-full", WIDTHS[width], className)}>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        {backHref && (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="mt-0.5 flex size-7 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-4" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            {titleMetadata}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {(primaryAction || secondaryActions) && (
          <div className="flex flex-wrap items-center gap-2">
            {secondaryActions}
            {primaryAction}
          </div>
        )}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

/** Two-column Shopify layout: main content plus a narrower sidebar column. */
export function AdminLayoutColumns({
  main,
  aside,
}: {
  main: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4">{main}</div>
      {aside && <div className="space-y-4">{aside}</div>}
    </div>
  );
}
