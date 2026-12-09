import { cn } from "@/lib/utils";

interface AdminCardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Set false when children manage their own padding (tables, sectioned content). */
  padded?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function AdminCard({
  title,
  description,
  actions,
  padded = true,
  className,
  children,
}: AdminCardProps) {
  const hasHeader = title || description || actions;
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl bg-card text-card-foreground shadow-[0_1px_0_0_rgba(0,0,0,0.05)] ring-1 ring-black/[0.08] dark:ring-white/10",
        className,
      )}
    >
      {hasHeader && (
        <header
          className={cn(
            "flex items-start gap-3 px-4 pt-4",
            !padded && "pb-3",
          )}
        >
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {description && (
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      {children && (
        <div className={cn(padded && (hasHeader ? "px-4 pt-3 pb-4" : "p-4"))}>
          {children}
        </div>
      )}
    </section>
  );
}

export function AdminCardSection({
  title,
  className,
  children,
}: {
  title?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("border-t px-4 py-4 first:border-t-0", className)}>
      {title && (
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}
