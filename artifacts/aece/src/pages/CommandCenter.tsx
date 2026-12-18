import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Cpu,
  Database,
  FlaskConical,
  Gavel,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EmptyView,
  ErrorView,
  EthicalIntelligenceNetwork,
  LoadingView,
  SectionTitle,
  VerdictPill,
  type VerdictKind,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { v1Api } from "@/lib/api/client";
import { useV1Analyses, useV1Decisions, useV1SystemStatus, v1QueryKeys } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth/AuthContext";

const DIVISIONS = [
  {
    href: "/cognition",
    code: "01",
    title: "Cognition Lab",
    tag: "5-Framework Reasoning",
    desc: "Multi-framework ethical evaluation with conflict spread & evidence inspection.",
    icon: BrainCircuit,
    accent: "from-blue-500/20 to-blue-500/5 border-blue-500/30 hover:border-blue-400/60",
    badge: "text-blue-400",
  },
  {
    href: "/systems",
    code: "02",
    title: "AI System Registry",
    tag: "Inventory & Lifecycle",
    desc: "Enterprise AI system inventory, risk classifications & accountable owners.",
    icon: Cpu,
    accent: "from-sky-500/20 to-cyan-500/5 border-sky-500/30 hover:border-sky-400/60",
    badge: "text-sky-400",
  },
  {
    href: "/fairness",
    code: "03",
    title: "Fairness Lab",
    tag: "Disparity Profiling",
    desc: "CSV attribute profiling, lawful-basis gate & demographic parity metrics.",
    icon: Scale,
    accent: "from-emerald-500/20 to-emerald-500/5 border-emerald-500/30 hover:border-emerald-400/60",
    badge: "text-emerald-400",
  },
  {
    href: "/risk",
    code: "04",
    title: "Risk Intelligence",
    tag: "5×5 Risk Matrix",
    desc: "Nine-domain operational risk heatmap, register & mitigation workflows.",
    icon: ShieldAlert,
    accent: "from-amber-500/20 to-orange-500/5 border-amber-500/30 hover:border-amber-400/60",
    badge: "text-amber-400",
  },
  {
    href: "/explainability",
    code: "05",
    title: "Explainability Lab",
    tag: "Traceable XAI",
    desc: "4-stage reasoning trace, evidence links & counterfactual sensitivity.",
    icon: Sparkles,
    accent: "from-cyan-500/20 to-cyan-500/5 border-cyan-500/30 hover:border-cyan-400/60",
    badge: "text-cyan-400",
  },
  {
    href: "/simulation",
    code: "06",
    title: "Simulation Lab",
    tag: "Scenario Studio",
    desc: "Multi-agent scenario specification, policy binding & pipeline readiness.",
    icon: FlaskConical,
    accent: "from-violet-500/20 to-purple-500/5 border-violet-500/30 hover:border-violet-400/60",
    badge: "text-violet-400",
  },
];

export function CommandCenter() {
  const { user, workspaces, activeWorkspaceId } = useAuth();
  const statusQuery = useV1SystemStatus();
  const decisionsQuery = useV1Decisions({ limit: 50 });
  const analysesQuery = useV1Analyses({ limit: 25 });
  const systemsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems"] as const,
    queryFn: () => v1Api.listAiSystems(),
  });
  const auditQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "audit"] as const,
    queryFn: () => v1Api.listAuditEvents(),
  });
  const risksQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "risks"] as const,
    queryFn: () => v1Api.listRisks(),
  });
  const fairnessQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "fairness", "evaluations"] as const,
    queryFn: () => v1Api.listFairnessEvaluations(),
  });

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canAuthor =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";
  const decisions = decisionsQuery.data?.decisions ?? [];
  const analyses = analysesQuery.data?.analyses ?? [];
  const systems = systemsQuery.data?.systems ?? [];
  const auditEvents = auditQuery.data?.events ?? [];
  const risks = risksQuery.data?.risks ?? [];
  const fairnessEvals = fairnessQuery.data?.evaluations ?? [];
  const status = statusQuery.data;
  const secondaryError =
    analysesQuery.error ?? systemsQuery.error ?? auditQuery.error ?? risksQuery.error ?? fairnessQuery.error;

  const frameworkAverages = useMemo(() => {
    if (decisions.length === 0) return [];
    const totals = { utilitarian: 0, deontological: 0, virtue: 0, care: 0, context: 0 };
    for (const d of decisions) {
      totals.utilitarian += d.frameworkScores.utilitarian;
      totals.deontological += d.frameworkScores.deontological;
      totals.virtue += d.frameworkScores.virtue;
      totals.care += d.frameworkScores.care;
      totals.context += d.frameworkScores.context;
    }
    const n = decisions.length;
    return [
      { name: "Utilitarian", score: Number((totals.utilitarian / n).toFixed(1)), fill: "#3B82F6" },
      { name: "Deontological", score: Number((totals.deontological / n).toFixed(1)), fill: "#06B6D4" },
      { name: "Virtue", score: Number((totals.virtue / n).toFixed(1)), fill: "#A855F7" },
      { name: "Care", score: Number((totals.care / n).toFixed(1)), fill: "#10B981" },
      { name: "Context", score: Number((totals.context / n).toFixed(1)), fill: "#F59E0B" },
    ];
  }, [decisions]);

  const verdictDistribution = useMemo(() => {
    if (decisions.length === 0) return [];
    const counts = { APPROVED: 0, CONDITIONAL: 0, FLAGGED: 0, BLOCKED: 0 };
    for (const d of decisions) {
      const v = d.isOverridden && d.overrideDecision ? d.overrideDecision : d.decision;
      if (v in counts) counts[v as keyof typeof counts] += 1;
    }
    return [
      { label: "Approved", count: counts.APPROVED, color: "bg-emerald-500", text: "text-emerald-400" },
      { label: "Conditional", count: counts.CONDITIONAL, color: "bg-amber-500", text: "text-amber-400" },
      { label: "Flagged", count: counts.FLAGGED, color: "bg-orange-500", text: "text-orange-400" },
      { label: "Blocked", count: counts.BLOCKED, color: "bg-red-500", text: "text-red-400" },
    ];
  }, [decisions]);

  if (statusQuery.isLoading || decisionsQuery.isLoading) {
    return <LoadingView label="Initializing Command Center..." />;
  }

  if (statusQuery.error || decisionsQuery.error) {
    return (
      <ErrorView
        title="Unable to load Command Center telemetry"
        error={statusQuery.error ?? decisionsQuery.error}
        onRetry={() => {
          void statusQuery.refetch();
          void decisionsQuery.refetch();
        }}
      />
    );
  }

  const flaggedOrBlocked =
    (status?.stats.flaggedCount ?? 0) + (status?.stats.blockedCount ?? 0);
  const highRiskSystems = systems.filter(
    (s) => s.riskTier === "HIGH" || s.riskTier === "CRITICAL",
  ).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Workspace Identity & Animated Intelligence Hero */}
      <section className="aece-glow-panel p-6 lg:p-8 overflow-hidden">
        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-8 items-center">
          <div className="xl:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-[10px] font-mono uppercase tracking-[0.14em] text-cyan-300">
                {activeWs?.name ?? "AECE Workspace"} · {activeWs?.role.toUpperCase() ?? "MEMBER"}
              </span>
              <VerdictPill
                status={status?.status === "online" ? "OK" : "DEGRADED"}
                label={
                  status?.status !== "online"
                    ? "API Degraded · Check SQLite"
                    : status?.aiProvider.available
                      ? "API Server Online · Local Ollama Available"
                      : "API Server Online · Deterministic Rule Engine"
                }
              />
            </div>

            {secondaryError && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                Some secondary division feeds failed to refresh cleanly. Reload or check individual modules.
              </div>
            )}

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight text-white leading-[1.15]">
                Welcome back,{" "}
                <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                  {user?.displayName ?? "Researcher"}
                </span>
              </h1>
              <p className="text-sm text-slate-300/85 max-w-2xl leading-relaxed">
                Autonomous Ethical Cognition Engine command environment. Monitor five-framework
                evaluations, governed AI inventories, fairness &amp; risk posture, and immutable
                accountability records.
              </p>
            </div>

            {/* Integrated Telemetry Readout (Non-generic card strip) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <p className="text-[10px] font-mono uppercase text-slate-400">Evaluations</p>
                <p className="text-xl font-mono font-bold text-cyan-400 mt-1">
                  {status?.stats.totalDecisions ?? decisions.length}
                </p>
                <p className="text-[10px] text-slate-400">{analyses.length} lab analyses</p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <p className="text-[10px] font-mono uppercase text-slate-400">Mean Score</p>
                <p className="text-xl font-mono font-bold text-emerald-400 mt-1">
                  {status ? status.stats.averageScore.toFixed(1) : "—"}
                </p>
                <p className="text-[10px] text-slate-400">5-lens composite</p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <p className="text-[10px] font-mono uppercase text-slate-400">Priority Queue</p>
                <p
                  className={`text-xl font-mono font-bold mt-1 ${
                    flaggedOrBlocked > 0 ? "text-amber-400" : "text-slate-200"
                  }`}
                >
                  {flaggedOrBlocked}
                </p>
                <p className="text-[10px] text-slate-400">Flagged / blocked</p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <p className="text-[10px] font-mono uppercase text-slate-400">AI Inventory</p>
                <p className="text-xl font-mono font-bold text-violet-400 mt-1">{systems.length}</p>
                <p className="text-[10px] text-slate-400">{highRiskSystems} high/critical</p>
              </div>
            </div>

            {/* Quick Actions + Backend Health Signals */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap gap-2">
                {canAuthor && (
                  <>
                    <Link href="/cognition">
                      <Button
                        type="button"
                        size="sm"
                        className="bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 text-white shadow-[0_8px_24px_-6px_rgba(56,189,248,0.5)]"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1.5" />
                        Evaluate Decision
                      </Button>
                    </Link>
                    <Link href="/systems">
                      <Button type="button" variant="outline" size="sm">
                        <Cpu className="w-3.5 h-3.5 mr-1.5 text-sky-400" />
                        Register System
                      </Button>
                    </Link>
                  </>
                )}
                <Link href="/governance">
                  <Button type="button" variant="outline" size="sm">
                    <Gavel className="w-3.5 h-3.5 mr-1.5 text-indigo-400" />
                    Governance ({flaggedOrBlocked})
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-emerald-400" />
                  SQLite: {status?.database.integrityOk ? "Available & Verified" : "Unavailable"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  {status?.aiProvider.available
                    ? `Local Ollama Available (${status.aiProvider.configuredModel ?? "model"})`
                    : "Local Ollama Unavailable · Rule Engine Active"}
                </span>
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 hidden md:block">
            <EthicalIntelligenceNetwork compact />
          </div>
        </div>
      </section>

      {/* Six Intelligence Divisions Launch Matrix */}
      <section className="space-y-3">
        <SectionTitle
          title="Six Intelligence Divisions"
          description="Dedicated analytical environments across the AECE 2.0 ethical governance stack."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {DIVISIONS.map((div) => {
            const Icon = div.icon;
            return (
              <Link
                key={div.href}
                href={div.href}
                className={`group rounded-xl border bg-gradient-to-br p-4 transition-all duration-200 backdrop-blur-md ${div.accent}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-black/35 border border-white/10 flex items-center justify-center">
                      <Icon className={`w-4 h-4 ${div.badge}`} />
                    </div>
                    <div>
                      <p className="text-[10px] font-mono text-slate-400">DIV {div.code}</p>
                      <h3 className="text-sm font-semibold text-white">{div.title}</h3>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </div>
                <p className={`text-[11px] font-mono mt-3 ${div.badge}`}>{div.tag}</p>
                <p className="text-xs text-slate-300/80 mt-1 leading-relaxed">{div.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Analytical Visualization + Timelines */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          <section className="aece-panel p-5 space-y-5 bg-card/80 backdrop-blur-xl">
            <SectionTitle
              title="Normative Framework & Verdict Telemetry"
              description="Live framework distribution computed from persisted /api/v1/decisions."
            />
            {frameworkAverages.length === 0 ? (
              <EmptyView
                title="No decision telemetry recorded yet"
                description="Run your first evaluation in Cognition Lab to populate the five-framework radar and distribution charts."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={frameworkAverages}>
                      <PolarGrid stroke="rgba(255,255,255,0.12)" />
                      <PolarAngleAxis
                        dataKey="name"
                        tick={{ fill: "#94A3B8", fontSize: 10 }}
                      />
                      <Radar
                        name="Mean Score"
                        dataKey="score"
                        stroke="#22D3EE"
                        fill="#3B82F6"
                        fillOpacity={0.35}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0B1120",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={frameworkAverages}
                        margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: "#94A3B8", fontSize: 10 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fill: "#94A3B8", fontSize: 10 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0B1120",
                            border: "1px solid rgba(255,255,255,0.12)",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="score" radius={[5, 5, 0, 0]} maxBarSize={36}>
                          {frameworkAverages.map((entry) => (
                            <Cell key={entry.name} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {verdictDistribution.map((v) => (
                      <div key={v.label} className="p-2.5 rounded-lg bg-white/[0.03] border border-white/10">
                        <p className="text-[10px] font-mono uppercase text-slate-400">{v.label}</p>
                        <p className={`text-base font-mono font-bold mt-0.5 ${v.text}`}>
                          {v.count}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Risk & Priority Summary Band */}
          <section className="aece-panel p-5 bg-card/80 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Risk, Fairness &amp; Governance Posture</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {risks.length} persisted risks ({risks.filter((r) => r.status !== "MITIGATED" && (r.residualSeverity === "HIGH" || r.residualSeverity === "CRITICAL" || r.residualSeverity === "SEVERE_LOW_PROBABILITY")).length} high/catastrophic) ·{" "}
                  {fairnessEvals.length} saved fairness evaluations · {highRiskSystems} high/critical AI systems ·{" "}
                  {flaggedOrBlocked} flagged/blocked decisions.
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Link href="/risk">
                <Button type="button" variant="outline" size="sm">
                  Risk Matrix ({risks.length})
                </Button>
              </Link>
              <Link href="/fairness">
                <Button type="button" variant="outline" size="sm">
                  Fairness Lab ({fairnessEvals.length})
                </Button>
              </Link>
            </div>
          </section>
        </div>

        {/* Right 4 Cols: Decision Activity Timeline + Audit Feed */}
        <div className="xl:col-span-4 space-y-6">
          <section className="aece-panel p-5 space-y-4 bg-card/80 backdrop-blur-xl">
            <SectionTitle
              title="Decision Timeline"
              actions={
                <Link href="/history" className="text-xs text-cyan-400 hover:underline">
                  View all
                </Link>
              }
            />
            {decisions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No decisions recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {decisions.slice(0, 5).map((d) => (
                  <Link
                    key={d.id}
                    href={`/explainability?decisionId=${d.id}`}
                    className="block p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 space-y-1.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-cyan-400">
                        DEC-{d.id} · {d.ethicalScore.toFixed(1)}
                      </span>
                      <VerdictPill status={d.decision as VerdictKind} label={d.decision} />
                    </div>
                    <p className="text-xs text-slate-200 line-clamp-2 leading-snug">
                      {d.scenario}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500">
                      {format(new Date(d.timestamp), "MMM d, yyyy · HH:mm")}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="aece-panel p-5 space-y-4 bg-card/80 backdrop-blur-xl">
            <SectionTitle
              title="Governance & Audit Ledger"
              actions={
                <Link href="/audit" className="text-xs text-teal-400 hover:underline">
                  Full ledger
                </Link>
              }
            />
            {auditEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground">No audit events logged yet.</p>
            ) : (
              <div className="space-y-3">
                {auditEvents.slice(0, 5).map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/audit?resourceType=${encodeURIComponent(ev.resourceType)}&resourceId=${encodeURIComponent(ev.resourceId)}`}
                    className="block text-xs space-y-0.5 border-l-2 border-teal-400/50 pl-3 hover:border-teal-300 transition-colors"
                  >
                    <p className="font-medium text-slate-200">{ev.actionSummary}</p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {ev.eventType} · {format(new Date(ev.createdAt), "MMM d, HH:mm")}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </motion.div>
  );
}
