import { cn } from "@/lib/utils";

interface EmptyStateProps {
  heading: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  heading,
  description,
  action,
  secondaryAction,
  footer,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-6 py-14 text-center",
        className,
      )}
    >
      <h2 className="text-base font-semibold">{heading}</h2>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {secondaryAction}
          {action}
        </div>
      )}
      {footer && (
        <div className="mt-6 text-xs text-muted-foreground">{footer}</div>
      )}
    </div>
  );
}
