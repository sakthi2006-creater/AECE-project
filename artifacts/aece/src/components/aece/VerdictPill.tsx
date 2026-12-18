import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type VerdictKind =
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

const VERDICT_CONFIG: Record<
  VerdictKind,
  { label: string; dot: string; badge: string; icon: typeof CheckCircle2 }
> = {
  APPROVED: {
    label: "Approved",
    dot: "bg-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/25",
    icon: CheckCircle2,
  },
  OK: {
    label: "Online",
    dot: "bg-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/25",
    icon: CheckCircle2,
  },
  CONDITIONAL: {
    label: "Conditional",
    dot: "bg-amber-400",
    badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
    icon: AlertTriangle,
  },
  FLAGGED: {
    label: "Flagged",
    dot: "bg-orange-400",
    badge: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/25",
    icon: AlertCircle,
  },
  BLOCKED: {
    label: "Blocked",
    dot: "bg-red-400",
    badge: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25",
    icon: ShieldAlert,
  },
  DEGRADED: {
    label: "Degraded",
    dot: "bg-red-400",
    badge: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25",
    icon: ShieldAlert,
  },
  PENDING: {
    label: "Pending",
    dot: "bg-slate-400",
    badge: "bg-muted text-muted-foreground border-border",
    icon: Clock,
  },
  UNAVAILABLE: {
    label: "Unavailable",
    dot: "bg-slate-400",
    badge: "bg-muted text-muted-foreground border-border",
    icon: AlertCircle,
  },
  FOUNDATION: {
    label: "Active",
    dot: "bg-cyan-400",
    badge: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/25",
    icon: Layers,
  },
  PLANNED: {
    label: "Configured",
    dot: "bg-violet-400",
    badge: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25",
    icon: Clock,
  },
};

export function VerdictPill({
  status,
  label,
  className,
}: {
  status: VerdictKind;
  label?: string;
  className?: string;
}) {
  const cfg = VERDICT_CONFIG[status] ?? VERDICT_CONFIG.PENDING;
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap",
        cfg.badge,
        className,
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{label ?? cfg.label}</span>
    </span>
  );
}
