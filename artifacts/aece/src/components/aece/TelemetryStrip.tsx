import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface TelemetryItem {
  label: string;
  value: ReactNode;
  sublabel?: string;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  icon?: ReactNode;
}

export function TelemetryStrip({
  items,
  className,
}: {
  items: TelemetryItem[];
  className?: string;
}) {
  const toneClass = (tone?: TelemetryItem["tone"]) => {
    switch (tone) {
      case "success":
        return "text-emerald-600 dark:text-emerald-400";
      case "warning":
        return "text-amber-600 dark:text-amber-400";
      case "danger":
        return "text-red-600 dark:text-red-400";
      case "info":
        return "text-cyan-600 dark:text-cyan-400";
      default:
        return "text-foreground";
    }
  };

  return (
    <div
      className={cn(
        "aece-panel grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-5 py-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="aece-label">{item.label}</span>
            {item.icon && <span className="text-muted-foreground">{item.icon}</span>}
          </div>
          <div
            className={cn(
              "text-2xl font-semibold font-mono tabular-nums tracking-tight",
              toneClass(item.tone),
            )}
          >
            {item.value}
          </div>
          {item.sublabel && (
            <p className="text-[11px] text-muted-foreground leading-snug">{item.sublabel}</p>
          )}
        </div>
      ))}
    </div>
  );
}
