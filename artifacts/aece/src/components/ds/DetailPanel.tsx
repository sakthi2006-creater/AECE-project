import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function DetailPanel({
  title,
  subtitle,
  badge,
  onClose,
  children,
  footer,
  className,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <aside
      aria-label={title}
      className={cn("aece-surface flex flex-col overflow-hidden", className)}
    >
      <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3 bg-muted/20">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-display font-semibold text-foreground truncate">
              {title}
            </h3>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground font-mono truncate">{subtitle}</p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail panel"
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="p-5 space-y-5 flex-1 overflow-y-auto">{children}</div>
      {footer && (
        <div className="px-5 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
          {footer}
        </div>
      )}
    </aside>
  );
}
