import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowUpRight, FileSearch, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EmptyView,
  ErrorView,
  LoadingView,
  PageShell,
  SectionTitle,
  VerdictPill,
  type VerdictKind,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { v1Api } from "@/lib/api/client";
import { useV1Analyses, useV1Decisions, v1QueryKeys } from "@/lib/api/hooks";
import type { FrameworkScores } from "@/lib/api/types";

type SelectedItem =
  | { kind: "analysis"; id: number }
  | { kind: "decision"; id: number };

const DEFAULT_WEIGHTS: FrameworkScores = {
  utilitarian: 0.25,
  deontological: 0.25,
  virtue: 0.2,
  care: 0.15,
  context: 0.15,
};

export function ExplainabilityLab() {
  const analysesQuery = useV1Analyses({ limit: 50 });
  const decisionsQuery = useV1Decisions({ limit: 50 });
  const weightsQuery = useQuery({
    queryKey: v1QueryKeys.weights(),
    queryFn: () => v1Api.getWeights(),
  });

  const analyses = analysesQuery.data?.analyses ?? [];
  const decisions = decisionsQuery.data?.decisions ?? [];

  const [selectedRef, setSelectedRef] = useState<SelectedItem | null>(null);
  const [utilWeightPct, setUtilWeightPct] = useState<number>(25);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const aId = Number(params.get("analysisId"));
    const dId = Number(params.get("decisionId"));
    if (Number.isInteger(aId) && aId > 0) {
      setSelectedRef({ kind: "analysis", id: aId });
    } else if (Number.isInteger(dId) && dId > 0) {
      setSelectedRef({ kind: "decision", id: dId });
    }
  }, []);

  useEffect(() => {
    if (weightsQuery.data) {
      setUtilWeightPct(Math.round(weightsQuery.data.utilitarian * 100));
    }
  }, [weightsQuery.data]);

  const effectiveRef = useMemo<SelectedItem | null>(() => {
    if (selectedRef) return selectedRef;
    if (analyses[0]) return { kind: "analysis", id: analyses[0].id };
    if (decisions[0]) return { kind: "decision", id: decisions[0].id };
    return null;
  }, [selectedRef, analyses, decisions]);

  const analysisDetailQuery = useQuery({
    queryKey: v1QueryKeys.analysis(effectiveRef?.kind === "analysis" ? effectiveRef.id : -1),
    queryFn: () => v1Api.getAnalysis(effectiveRef!.id),
    enabled: effectiveRef?.kind === "analysis",
  });

  const selectedDecision = useMemo(() => {
    if (effectiveRef?.kind !== "decision") return null;
    return decisions.find((d) => d.id === effectiveRef.id) ?? decisions[0] ?? null;
  }, [effectiveRef, decisions]);

  const selectedAnalysis = effectiveRef?.kind === "analysis" ? analysisDetailQuery.data ?? null : null;

  const activeSubject = useMemo(() => {
    if (effectiveRef?.kind === "analysis" && selectedAnalysis) {
      const scoreMap: FrameworkScores = {
        utilitarian: selectedAnalysis.frameworks.find((f) => f.framework === "utilitarian")?.score ?? 0,
        deontological: selectedAnalysis.frameworks.find((f) => f.framework === "deontological")?.score ?? 0,
        virtue: selectedAnalysis.frameworks.find((f) => f.framework === "virtue")?.score ?? 0,
        care: selectedAnalysis.frameworks.find((f) => f.framework === "care")?.score ?? 0,
        context: selectedAnalysis.frameworks.find((f) => f.framework === "context")?.score ?? 0,
      };
      return {
        label: `ANL-${selectedAnalysis.id}`,
        title: selectedAnalysis.title,
        verdict:
          selectedAnalysis.reviewStatus === "OVERRIDDEN" && selectedAnalysis.reviewedVerdict
            ? selectedAnalysis.reviewedVerdict
            : selectedAnalysis.verdict,
        score: selectedAnalysis.compositeScore,
        narrative: selectedAnalysis.description,
        explanation: selectedAnalysis.uncertaintyNotes,
        alternatives: selectedAnalysis.alternatives.map((a) => a.title),
        scores: scoreMap,
        criticalAlerts: selectedAnalysis.criticalAlerts ?? [],
        unresolvedConflicts: selectedAnalysis.unresolvedConflicts ?? [],
        frameworks: selectedAnalysis.frameworks,
        evidence: selectedAnalysis.evidence,
        resourceType: "analysis",
        resourceId: String(selectedAnalysis.id),
      };
    }
    if (effectiveRef?.kind === "decision" && selectedDecision) {
      return {
        label: `DEC-${selectedDecision.id}`,
        title: selectedDecision.scenario,
        verdict:
          selectedDecision.isOverridden && selectedDecision.overrideDecision
            ? selectedDecision.overrideDecision
            : selectedDecision.decision,
        score: selectedDecision.ethicalScore,
        narrative: selectedDecision.scenario,
        explanation: selectedDecision.explanation,
        alternatives: selectedDecision.alternatives,
        scores: selectedDecision.frameworkScores,
        criticalAlerts: [],
        unresolvedConflicts: [],
        frameworks: [],
        evidence: [],
        resourceType: "decision",
        resourceId: String(selectedDecision.id),
      };
    }
    return null;
  }, [effectiveRef, selectedAnalysis, selectedDecision]);

  const chartData = useMemo(() => {
    if (!activeSubject) return [];
    const s = activeSubject.scores;
    return [
      { name: "Utilitarian", score: s.utilitarian, fill: "#3B82F6" },
      { name: "Deontological", score: s.deontological, fill: "#06B6D4" },
      { name: "Virtue", score: s.virtue, fill: "#A855F7" },
      { name: "Care", score: s.care, fill: "#10B981" },
      { name: "Context", score: s.context, fill: "#F59E0B" },
    ];
  }, [activeSubject]);

  const conflictSpread = useMemo(() => {
    if (!activeSubject) return 0;
    const vals = Object.values(activeSubject.scores);
    return Number((Math.max(...vals) - Math.min(...vals)).toFixed(1));
  }, [activeSubject]);

  const policyWeights = weightsQuery.data ?? DEFAULT_WEIGHTS;
  const counterfactualScore = useMemo(() => {
    if (!activeSubject) return 0;
    const wU = utilWeightPct / 100;
    const otherSum =
      policyWeights.deontological +
      policyWeights.virtue +
      policyWeights.care +
      policyWeights.context;
    const scale = otherSum > 0 ? (1 - wU) / otherSum : (1 - wU) / 4;
    const wD = otherSum > 0 ? policyWeights.deontological * scale : (1 - wU) / 4;
    const wV = otherSum > 0 ? policyWeights.virtue * scale : (1 - wU) / 4;
    const wC = otherSum > 0 ? policyWeights.care * scale : (1 - wU) / 4;
    const wX = otherSum > 0 ? policyWeights.context * scale : (1 - wU) / 4;
    const s = activeSubject.scores;
    return Number(
      (s.utilitarian * wU + s.deontological * wD + s.virtue * wV + s.care * wC + s.context * wX).toFixed(1),
    );
  }, [activeSubject, utilWeightPct, policyWeights]);

  if (analysesQuery.isLoading && decisionsQuery.isLoading) {
    return <LoadingView label="Loading Explainability Lab..." />;
  }

  if (analysesQuery.error && decisionsQuery.error) {
    return (
      <ErrorView
        title="Unable to load explainability records"
        error={analysesQuery.error ?? decisionsQuery.error}
        onRetry={() => {
          void analysesQuery.refetch();
          void decisionsQuery.refetch();
        }}
      />
    );
  }

  return (
    <PageShell
      eyebrow="Division 05 · Traceable Reasoning & Counterfactual XAI"
      title="Explainability Lab"
      accent="cyan"
      description="Inspect five-framework reasoning traces, rules applied, missing evidence, unresolved ethical conflicts, and workspace-weighted counterfactual sensitivity."
      badge={<VerdictPill status="FOUNDATION" label="Traceable Reasoning Active" />}
      actions={
        <Link
          href={
            activeSubject
              ? `/audit?resourceType=${activeSubject.resourceType}&resourceId=${activeSubject.resourceId}`
              : "/audit"
          }
        >
          <Button type="button" variant="outline" size="sm">
            <FileSearch className="w-3.5 h-3.5 mr-1.5 text-teal-400" />
            Audit Traceability <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </Link>
      }
    >
      {analyses.length === 0 && decisions.length === 0 ? (
        <EmptyView
          icon={<Sparkles className="w-6 h-6" />}
          title="No evaluations available to explain"
          description="Run an evaluation in Cognition Lab first to inspect its reasoning trace, evidence records, and framework contributions."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Explorer Selector: Analyses + Legacy Decisions */}
          <div className="xl:col-span-4 aece-panel overflow-hidden bg-card/85 backdrop-blur-xl">
            <div className="p-4 border-b border-white/10">
              <SectionTitle
                title="Evaluation Explorer"
                description={`${analyses.length} Cognition Lab analyses · ${decisions.length} historical decisions`}
              />
            </div>
            <div className="divide-y divide-white/10 max-h-[600px] overflow-y-auto">
              {analyses.map((a) => {
                const active = effectiveRef?.kind === "analysis" && effectiveRef.id === a.id;
                return (
                  <button
                    key={`anl-${a.id}`}
                    type="button"
                    onClick={() => setSelectedRef({ kind: "analysis", id: a.id })}
                    className={`w-full text-left px-4 py-3.5 transition-colors space-y-1.5 ${
                      active ? "bg-cyan-500/12 border-l-2 border-l-cyan-400" : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-cyan-400">
                        ANL-{a.id} · {a.compositeScore.toFixed(1)}
                      </span>
                      <VerdictPill status={a.verdict as VerdictKind} label={a.verdict} />
                    </div>
                    <p className="text-xs text-slate-200 line-clamp-2">{a.title}</p>
                  </button>
                );
              })}
              {decisions.map((d) => {
                const active = effectiveRef?.kind === "decision" && effectiveRef.id === d.id;
                return (
                  <button
                    key={`dec-${d.id}`}
                    type="button"
                    onClick={() => setSelectedRef({ kind: "decision", id: d.id })}
                    className={`w-full text-left px-4 py-3.5 transition-colors space-y-1.5 ${
                      active ? "bg-blue-500/12 border-l-2 border-l-blue-400" : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-blue-400">
                        DEC-{d.id} · {d.ethicalScore.toFixed(1)}
                      </span>
                      <VerdictPill status={d.decision as VerdictKind} label={d.decision} />
                    </div>
                    <p className="text-xs text-slate-200 line-clamp-2">{d.scenario}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4-Stage Trace + Per-Framework Evidence + Counterfactual */}
          <div className="xl:col-span-8 space-y-6">
            {effectiveRef?.kind === "analysis" && analysisDetailQuery.isLoading ? (
              <LoadingView label="Loading detailed Cognition trace..." />
            ) : effectiveRef?.kind === "analysis" && analysisDetailQuery.error ? (
              <ErrorView
                title="Unable to load analysis detail"
                error={analysisDetailQuery.error}
                onRetry={() => void analysisDetailQuery.refetch()}
              />
            ) : activeSubject ? (
              <>
                <div className="aece-panel p-6 space-y-5 bg-card/85 backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-cyan-400">
                        Rule-Based Reasoning Trace (Deterministic Rubric, Not ML Post-Hoc XAI)
                      </span>
                      <h2 className="text-lg font-bold text-white mt-0.5">
                        {activeSubject.label} · {activeSubject.title}
                      </h2>
                    </div>
                    <VerdictPill
                      status={activeSubject.verdict as VerdictKind}
                      label={activeSubject.verdict}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-blue-500/25 space-y-1.5">
                      <p className="aece-label text-blue-400">01 · Scenario Input &amp; Context</p>
                      <p className="text-slate-200 leading-relaxed">{activeSubject.narrative}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-cyan-500/25 space-y-1.5">
                      <p className="aece-label text-cyan-400">02 · Engine Uncertainty &amp; Scope</p>
                      <p className="text-slate-200 leading-relaxed">{activeSubject.explanation}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-amber-500/25 space-y-1.5">
                      <p className="aece-label text-amber-400">03 · Ethical Conflict Spread</p>
                      <p className="text-xl font-mono font-bold text-white">{conflictSpread} pts</p>
                      {activeSubject.unresolvedConflicts.length > 0 ? (
                        activeSubject.unresolvedConflicts.map((c) => (
                          <p key={c} className="text-amber-200">
                            • {c}
                          </p>
                        ))
                      ) : (
                        <p className="text-slate-400">
                          Divergence between highest and lowest scoring normative frameworks.
                        </p>
                      )}
                    </div>
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-emerald-500/25 space-y-1.5">
                      <p className="aece-label text-emerald-400">04 · Recommended Alternatives</p>
                      <p className="text-slate-200">
                        {activeSubject.alternatives.length > 0
                          ? activeSubject.alternatives.join(" · ")
                          : "No alternative actions recorded."}
                      </p>
                    </div>
                  </div>
                </div>

                {activeSubject.frameworks.length > 0 && (
                  <div className="aece-panel p-5 space-y-3 bg-card/85 backdrop-blur-xl text-xs">
                    <SectionTitle
                      title="Per-Framework Rules, Evidence & Reasoning"
                      description="Independent framework outputs persisted in SQLite."
                    />
                    <div className="space-y-2.5">
                      {activeSubject.frameworks.map((fw) => (
                        <div
                          key={fw.framework}
                          className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold capitalize text-white">
                              {fw.framework} ({fw.score.toFixed(1)} · weight {(fw.weightApplied * 100).toFixed(0)}%)
                            </span>
                            {fw.outcome && (
                              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-cyan-300">
                                {fw.outcome}
                              </span>
                            )}
                          </div>
                          {fw.reasoning && <p className="text-slate-300">{fw.reasoning}</p>}
                          <p className="font-mono text-[11px] text-slate-400">
                            Rules: {fw.rulesApplied.join(" | ")}
                          </p>
                          {fw.missingEvidence.length > 0 && (
                            <p className="text-amber-300">
                              Missing evidence: {fw.missingEvidence.join("; ")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="aece-panel p-5 space-y-3 bg-card/85 backdrop-blur-xl">
                    <SectionTitle title="Five-Framework Contributions" />
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                          <XAxis dataKey="name" tick={{ fill: "#94A3B8", fontSize: 10 }} axisLine={false} tickLine={false} />
                          <YAxis domain={[0, 100]} tick={{ fill: "#94A3B8", fontSize: 10 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0B1120",
                              border: "1px solid rgba(255,255,255,0.15)",
                              borderRadius: "8px",
                              fontSize: "12px",
                            }}
                          />
                          <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={38}>
                            {chartData.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
                    <SectionTitle
                      title="Counterfactual Weight Sensitivity"
                      description="Shifts Utilitarian policy emphasis while scaling remaining workspace policy weights proportionally (excludes hard-constraint vetoes)."
                    />
                    <div className="space-y-2 pt-2">
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-slate-300">Utilitarian Emphasis</span>
                        <span className="text-cyan-400 font-bold">{utilWeightPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={80}
                        value={utilWeightPct}
                        onChange={(e) => setUtilWeightPct(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    <div className="p-4 rounded-xl bg-white/[0.04] border border-cyan-500/25 flex items-center justify-between">
                      <div>
                        <p className="aece-label text-cyan-400">Counterfactual Composite</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Persisted score: {activeSubject.score.toFixed(1)}
                        </p>
                      </div>
                      <span className="text-3xl font-mono font-bold text-cyan-300">
                        {counterfactualScore}
                      </span>
                    </div>
                  </section>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </PageShell>
  );
}
