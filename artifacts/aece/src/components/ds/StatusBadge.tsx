import type { ReactNode } from "react";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldAlert,
  HelpCircle,
  Layers,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusKind =
  | "APPROVED"
  | "CONDITIONAL"
  | "FLAGGED"
  | "BLOCKED"
  | "PENDING"
  | "UNAVAILABLE"
  | "FOUNDATION"
  | "PLANNED"
  | "OK"
  | "DEGRADED";

const STATUS_MAP: Record<
  StatusKind,
  { label: string; classes: string; icon: ReactNode }
> = {
  APPROVED: {
    label: "Approved",
    classes: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  OK: {
    label: "Healthy",
    classes: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  CONDITIONAL: {
    label: "Conditional",
    classes: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30",
    icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  FOUNDATION: {
    label: "Active",
    classes: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30",
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  FLAGGED: {
    label: "Flagged",
    classes: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  DEGRADED: {
    label: "Degraded",
    classes: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  PENDING: {
    label: "Pending Review",
    classes: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
    icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  BLOCKED: {
    label: "Blocked",
    classes: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30",
    icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  UNAVAILABLE: {
    label: "Unavailable",
    classes: "bg-muted text-muted-foreground border-border",
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  PLANNED: {
    label: "Awaiting Backend",
    classes: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30",
    icon: <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const normalized = status.toUpperCase() as StatusKind;
  const cfg = STATUS_MAP[normalized] ?? {
    label: status,
    classes: "bg-muted text-muted-foreground border-border",
    icon: <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap",
        cfg.classes,
        className,
      )}
    >
      {cfg.icon}
      <span>{label ?? cfg.label}</span>
    </span>
  );
}
