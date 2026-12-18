import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type DomainAccent = "blue" | "cyan" | "emerald" | "amber" | "violet" | "teal";

const ACCENT_RADIAL: Record<DomainAccent, string> = {
  blue: "radial-gradient(circle at 88% 12%, rgba(59,130,246,0.18) 0%, transparent 58%)",
  cyan: "radial-gradient(circle at 88% 12%, rgba(6,182,212,0.18) 0%, transparent 58%)",
  emerald: "radial-gradient(circle at 88% 12%, rgba(16,185,129,0.16) 0%, transparent 58%)",
  amber: "radial-gradient(circle at 88% 12%, rgba(245,158,11,0.16) 0%, transparent 58%)",
  violet: "radial-gradient(circle at 88% 12%, rgba(139,92,246,0.18) 0%, transparent 58%)",
  teal: "radial-gradient(circle at 88% 12%, rgba(20,184,166,0.16) 0%, transparent 58%)",
};

const ACCENT_BAR: Record<DomainAccent, string> = {
  blue: "from-blue-500 via-sky-400 to-transparent",
  cyan: "from-cyan-400 via-teal-400 to-transparent",
  emerald: "from-emerald-400 via-teal-400 to-transparent",
  amber: "from-amber-400 via-orange-500 to-transparent",
  violet: "from-violet-400 via-purple-500 to-transparent",
  teal: "from-teal-400 via-cyan-400 to-transparent",
};

const ACCENT_EYEBROW: Record<DomainAccent, string> = {
  blue: "text-blue-400",
  cyan: "text-cyan-400",
  emerald: "text-emerald-400",
  amber: "text-amber-400",
  violet: "text-violet-400",
  teal: "text-teal-400",
};

export function PageShell({
  eyebrow,
  title,
  description,
  badge,
  actions,
  accent = "blue",
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  accent?: DomainAccent;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={cn("space-y-6", className)}
    >
      <header className="relative overflow-hidden rounded-2xl bg-card/80 backdrop-blur-xl border border-white/10 px-6 py-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between shadow-[0_16px_48px_-24px_rgba(0,0,0,0.75)]">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: ACCENT_RADIAL[accent] }}
        />
        <div
          className={cn("absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r", ACCENT_BAR[accent])}
        />
        <div className="relative z-10 space-y-1.5 min-w-0">
          {eyebrow && (
            <p className={cn("text-[11px] font-mono uppercase tracking-[0.14em]", ACCENT_EYEBROW[accent])}>
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
      </header>
      {children}
    </motion.div>
  );
}

export function SectionTitle({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-2", className)}>
      <div>
        <h2 className="text-sm font-semibold text-foreground tracking-tight">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
