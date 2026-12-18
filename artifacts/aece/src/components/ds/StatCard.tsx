import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  const toneValueClass = {
    default: "text-foreground",
    success: "text-emerald-600 dark:text-emerald-400",
    warning: "text-amber-600 dark:text-amber-400",
    danger: "text-red-600 dark:text-red-400",
    info: "text-cyan-600 dark:text-cyan-400",
  }[tone];

  return (
    <div className={cn("aece-surface p-5 flex flex-col justify-between gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      <div className={cn("text-2xl sm:text-3xl font-semibold font-mono tabular-nums", toneValueClass)}>
        {value}
      </div>
      {sublabel && <p className="text-xs text-muted-foreground leading-snug">{sublabel}</p>}
    </div>
  );
}

export function MetricCard({
  title,
  value,
  unit,
  description,
  footer,
  className,
}: {
  title: string;
  value: ReactNode;
  unit?: string;
  description?: string;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("aece-surface p-5 space-y-2.5", className)}>
      <div className="text-xs font-medium text-muted-foreground">{title}</div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold font-mono tabular-nums text-foreground">
          {value}
        </span>
        {unit && <span className="text-xs font-mono text-muted-foreground">{unit}</span>}
      </div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
      {footer && <div className="pt-2 border-t border-border/70 text-xs">{footer}</div>}
    </div>
  );
}
