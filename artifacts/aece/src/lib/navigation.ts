import {
  Activity,
  BrainCircuit,
  Cpu,
  Scale,
  ShieldAlert,
  Sparkles,
  FlaskConical,
  Gavel,
  History,
  FileSearch,
  Microscope,
  FileText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavGroupId =
  | "Overview"
  | "Intelligence"
  | "Evaluation"
  | "Governance"
  | "Research & Reporting"
  | "Workspace";

export type DomainAccent = "blue" | "cyan" | "emerald" | "amber" | "violet" | "teal";

export interface NavItem {
  href: string;
  label: string;
  shortDescription: string;
  icon: LucideIcon;
  group: NavGroupId;
  accent: DomainAccent;
  accentTextClass: string;
  accentBgClass: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Command Center",
    shortDescription: "Executive ethical intelligence & governance overview",
    icon: Activity,
    group: "Overview",
    accent: "cyan",
    accentTextClass: "text-cyan-400",
    accentBgClass: "bg-cyan-500/15 border-cyan-500/35",
  },
  {
    href: "/cognition",
    label: "Cognition Lab",
    shortDescription: "Multi-framework ethical reasoning workspace",
    icon: BrainCircuit,
    group: "Intelligence",
    accent: "blue",
    accentTextClass: "text-blue-400",
    accentBgClass: "bg-blue-500/15 border-blue-500/35",
  },
  {
    href: "/explainability",
    label: "Explainability Lab",
    shortDescription: "Traceable evidence, framework conflicts & XAI",
    icon: Sparkles,
    group: "Intelligence",
    accent: "cyan",
    accentTextClass: "text-cyan-400",
    accentBgClass: "bg-cyan-500/15 border-cyan-500/35",
  },
  {
    href: "/simulation",
    label: "Simulation Lab",
    shortDescription: "Controlled multi-agent ethical scenarios",
    icon: FlaskConical,
    group: "Intelligence",
    accent: "violet",
    accentTextClass: "text-violet-400",
    accentBgClass: "bg-violet-500/15 border-violet-500/35",
  },
  {
    href: "/systems",
    label: "AI System Registry",
    shortDescription: "Governed AI systems, owners & model inventory",
    icon: Cpu,
    group: "Evaluation",
    accent: "blue",
    accentTextClass: "text-sky-400",
    accentBgClass: "bg-sky-500/15 border-sky-500/35",
  },
  {
    href: "/fairness",
    label: "Fairness Lab",
    shortDescription: "Dataset profiling & group fairness metrics",
    icon: Scale,
    group: "Evaluation",
    accent: "emerald",
    accentTextClass: "text-emerald-400",
    accentBgClass: "bg-emerald-500/15 border-emerald-500/35",
  },
  {
    href: "/risk",
    label: "Risk Intelligence",
    shortDescription: "Nine-domain operational & societal risk matrix",
    icon: ShieldAlert,
    group: "Evaluation",
    accent: "amber",
    accentTextClass: "text-amber-400",
    accentBgClass: "bg-amber-500/15 border-amber-500/35",
  },
  {
    href: "/governance",
    label: "Governance Center",
    shortDescription: "Review workflows, roles, overrides & policies",
    icon: Gavel,
    group: "Governance",
    accent: "violet",
    accentTextClass: "text-indigo-400",
    accentBgClass: "bg-indigo-500/15 border-indigo-500/35",
  },
  {
    href: "/history",
    label: "Decision History",
    shortDescription: "Searchable historical evaluation explorer",
    icon: History,
    group: "Governance",
    accent: "blue",
    accentTextClass: "text-blue-400",
    accentBgClass: "bg-blue-500/15 border-blue-500/35",
  },
  {
    href: "/audit",
    label: "Audit Trail",
    shortDescription: "Append-only workspace audit event log",
    icon: FileSearch,
    group: "Governance",
    accent: "teal",
    accentTextClass: "text-teal-400",
    accentBgClass: "bg-teal-500/15 border-teal-500/35",
  },
  {
    href: "/research",
    label: "Research Workbench",
    shortDescription: "Hypotheses, methodologies & experiment runs",
    icon: Microscope,
    group: "Research & Reporting",
    accent: "violet",
    accentTextClass: "text-violet-400",
    accentBgClass: "bg-violet-500/15 border-violet-500/35",
  },
  {
    href: "/reports",
    label: "Reports",
    shortDescription: "Structured compliance & assessment exports",
    icon: FileText,
    group: "Research & Reporting",
    accent: "blue",
    accentTextClass: "text-blue-400",
    accentBgClass: "bg-blue-500/15 border-blue-500/35",
  },
  {
    href: "/settings",
    label: "Settings",
    shortDescription: "Workspace profile, local AI & session security",
    icon: Settings,
    group: "Workspace",
    accent: "cyan",
    accentTextClass: "text-cyan-400",
    accentBgClass: "bg-cyan-500/15 border-cyan-500/35",
  },
];

export const NAV_GROUPS: NavGroupId[] = [
  "Overview",
  "Intelligence",
  "Evaluation",
  "Governance",
  "Research & Reporting",
  "Workspace",
];

export function resolveRouteMeta(pathname: string): {
  title: string;
  group: string;
  breadcrumbs: Array<{ label: string; href?: string }>;
} {
  if (pathname.startsWith("/systems/")) {
    return {
      title: "AI System Profile",
      group: "Evaluation",
      breadcrumbs: [
        { label: "AECE 2.0", href: "/" },
        { label: "AI System Registry", href: "/systems" },
        { label: "System Profile" },
      ],
    };
  }
  if (pathname === "/scenario") {
    return {
      title: "Cognition Lab",
      group: "Intelligence",
      breadcrumbs: [
        { label: "AECE 2.0", href: "/" },
        { label: "Intelligence" },
        { label: "Cognition Lab" },
      ],
    };
  }
  const match = NAV_ITEMS.find((item) => item.href === pathname);
  if (!match) {
    return {
      title: "Not Found",
      group: "Workspace",
      breadcrumbs: [{ label: "AECE 2.0", href: "/" }, { label: "Not Found" }],
    };
  }
  if (match.href === "/") {
    return {
      title: match.label,
      group: match.group,
      breadcrumbs: [{ label: "AECE 2.0", href: "/" }, { label: "Command Center" }],
    };
  }
  return {
    title: match.label,
    group: match.group,
    breadcrumbs: [
      { label: "AECE 2.0", href: "/" },
      { label: match.group },
      { label: match.label },
    ],
  };
}
