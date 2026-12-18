import type { ReactNode } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingView({
  label = "Loading workspace data...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-6", className)} role="status" aria-live="polite">
      <div className="aece-panel p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-3 w-40 bg-white/10" />
            <Skeleton className="h-7 w-72 bg-white/10" />
            <Skeleton className="h-3.5 w-96 max-w-full bg-white/5" />
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-cyan-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{label}</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="aece-panel p-4 space-y-2.5">
            <Skeleton className="h-3 w-24 bg-white/10" />
            <Skeleton className="h-7 w-20 bg-white/10" />
            <Skeleton className="h-3 w-36 bg-white/5" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Skeleton className="lg:col-span-5 h-64 rounded-xl bg-white/5" />
        <Skeleton className="lg:col-span-7 h-64 rounded-xl bg-white/5" />
      </div>
    </div>
  );
}

export function EmptyView({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "aece-panel-muted p-10 flex flex-col items-center justify-center text-center gap-3.5",
        className,
      )}
    >
      {icon && (
        <div className="w-11 h-11 rounded-xl bg-card/90 border border-white/10 flex items-center justify-center text-cyan-400 shadow-inner">
          {icon}
        </div>
      )}
      <div className="space-y-1.5 max-w-md">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ErrorView({
  title = "Unable to load data",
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
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "An unexpected error occurred.";
  return (
    <div
      role="alert"
      className={cn(
        "aece-panel p-6 border-destructive/40 bg-destructive/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Retry
        </Button>
      )}
    </div>
  );
}
