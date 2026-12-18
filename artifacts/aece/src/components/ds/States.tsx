import type { ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { V1ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

export function LoadingState({
  label = "Loading data...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "aece-surface p-10 flex flex-col items-center justify-center gap-3 text-muted-foreground min-h-[220px]",
        className,
      )}
    >
      <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "aece-surface p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-3",
        className,
      )}
    >
      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
        {icon ?? <Inbox className="w-5 h-5" aria-hidden="true" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-display font-semibold text-foreground">{title}</h3>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load resource",
  error,
  onRetry,
  className,
}: {
  title?: string;
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const message =
    error instanceof V1ApiError
      ? `${error.message}${error.requestId ? ` (Request ID: ${error.requestId})` : ""}`
      : error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : "An unexpected network or server error occurred.";

  return (
    <div
      role="alert"
      className={cn(
        "aece-surface border-destructive/40 p-6 flex flex-col gap-3",
        className,
      )}
    >
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h3 className="text-sm font-display font-semibold">{title}</h3>
      </div>
      <p className="text-xs sm:text-sm font-mono text-muted-foreground break-words">{message}</p>
      {onRetry && (
        <div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-medium border border-border transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
