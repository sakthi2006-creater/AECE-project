import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "wouter";
import {
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Heart,
  Layers,
  Play,
  Scale,
  Shield,
  Sparkles,
} from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  EmptyView,
  ErrorView,
  Field,
  FilterTabs,
  LoadingView,
  PageShell,
  SectionTitle,
  VerdictPill,
  type VerdictKind,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { v1Api } from "@/lib/api/client";
import { useCreateV1Analysis, useV1Analyses, v1QueryKeys } from "@/lib/api/hooks";
import type { AnalysisDetail, CognitionFrameworkId } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";

type IntakeTab = "scenario" | "evidence" | "frameworks";

const FRAMEWORK_META: Array<{
  id: CognitionFrameworkId;
  label: string;
  focus: string;
  icon: typeof Scale;
  colorHex: string;
  badgeClass: string;
  barClass: string;
}> = [
  {
    id: "utilitarian",
    label: "Utilitarian",
    focus: "Net welfare & aggregate outcomes",
    icon: Scale,
    colorHex: "#3B82F6",
    badgeClass: "border-blue-500/40 bg-blue-500/10 text-blue-300",
    barClass: "bg-blue-500",
  },
  {
    id: "deontological",
    label: "Deontological",
    focus: "Duties, rights & universal rules",
    icon: Shield,
    colorHex: "#06B6D4",
    badgeClass: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
    barClass: "bg-cyan-500",
  },
  {
    id: "virtue",
    label: "Virtue Ethics",
    focus: "Integrity, transparency & wisdom",
    icon: Sparkles,
    colorHex: "#A855F7",
    badgeClass: "border-violet-500/40 bg-violet-500/10 text-violet-300",
    barClass: "bg-violet-500",
  },
  {
    id: "care",
    label: "Care Ethics",
    focus: "Vulnerability & relational equity",
    icon: Heart,
    colorHex: "#10B981",
    badgeClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    barClass: "bg-emerald-500",
  },
  {
    id: "context",
    label: "Contextual",
    focus: "Domain norms & operational fit",
    icon: Layers,
    colorHex: "#F59E0B",
    badgeClass: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    barClass: "bg-amber-500",
  },
];

export function CognitionLab() {
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canAuthor =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";

  const analysesQuery = useV1Analyses({ limit: 50 });
  const systemsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems"] as const,
    queryFn: () => v1Api.listAiSystems(),
  });
  const createAnalysis = useCreateV1Analysis();

  const [intakeTab, setIntakeTab] = useState<IntakeTab>("scenario");
  const [mode, setMode] = useState<"ai" | "human">("ai");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [decisionOwner, setDecisionOwner] = useState("");
  const [linkedSystemId, setLinkedSystemId] = useState("");
  const [stakeholdersText, setStakeholdersText] = useState("");
  const [evidenceText, setEvidenceText] = useState("");
  const [alternativesText, setAlternativesText] = useState("");
  const [safeguards, setSafeguards] = useState("");
  const [selectedFrameworks, setSelectedFrameworks] = useState<CognitionFrameworkId[]>([
    "utilitarian",
    "deontological",
    "virtue",
    "care",
    "context",
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisDetail | null>(null);
  const [focusedFramework, setFocusedFramework] = useState<string>("utilitarian");
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);

  const analyses = analysesQuery.data?.analyses ?? [];
  const systems = systemsQuery.data?.systems ?? [];

  const toggleFramework = (id: CognitionFrameworkId) => {
    setSelectedFrameworks((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((f) => f !== id)
          : prev
        : [...prev, id],
    );
  };

  const handleLoadAnalysis = async (id: number) => {
    setLoadingDetailId(id);
    try {
      const detail = await v1Api.getAnalysis(id);
      setActiveAnalysis(detail);
      if (detail.frameworks[0]) {
        setFocusedFramework(detail.frameworks[0].framework);
      }
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to load analysis detail",
        description: err instanceof Error ? err.message : "Unable to load persisted analysis.",
      });
    } finally {
      setLoadingDetailId(null);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sysId = params.get("systemId");
    const anlId = params.get("analysisId");
    if (sysId) setLinkedSystemId(sysId);
    if (anlId && Number.isInteger(Number(anlId)) && Number(anlId) > 0) {
      void handleLoadAnalysis(Number(anlId));
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setFormError("Decision title and scenario description are required.");
      setIntakeTab("scenario");
      return;
    }
    setFormError(null);

    const splitLines = (raw: string) =>
      raw
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

    const linkedSystem = systems.find((s) => String(s.id) === linkedSystemId);
    const contextNote = linkedSystem
      ? `Linked AI System: ${linkedSystem.name} (${linkedSystem.riskTier} risk, ${linkedSystem.deploymentStatus})`
      : undefined;

    try {
      const result = await createAnalysis.mutateAsync({
        mode,
        title: title.trim(),
        description: description.trim(),
        context: contextNote,
        decisionOwner: decisionOwner.trim() || undefined,
        stakeholders: splitLines(stakeholdersText),
        evidence: splitLines(evidenceText),
        alternatives: splitLines(alternativesText),
        safeguards: safeguards.trim() || undefined,
        selectedFrameworks,
        aiSystemId: linkedSystem ? linkedSystem.id : undefined,
      });
      setActiveAnalysis(result);
      if (result.frameworks[0]) {
        setFocusedFramework(result.frameworks[0].framework);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Evaluation failed.");
    }
  };

  const conflictSpread = useMemo(() => {
    if (!activeAnalysis) return null;
    if (activeAnalysis.conflictSpread !== undefined && activeAnalysis.conflictSpread !== null) {
      return activeAnalysis.conflictSpread;
    }
    if (activeAnalysis.frameworks.length < 2) return null;
    const scores = activeAnalysis.frameworks.map((f) => f.score);
    return Number((Math.max(...scores) - Math.min(...scores)).toFixed(1));
  }, [activeAnalysis]);

  const radarData = useMemo(() => {
    if (!activeAnalysis) return [];
    return activeAnalysis.frameworks.map((f) => ({
      framework: f.framework.charAt(0).toUpperCase() + f.framework.slice(1),
      score: Number(f.score.toFixed(1)),
    }));
  }, [activeAnalysis]);

  const activeFwDetail = useMemo(() => {
    if (!activeAnalysis) return null;
    return (
      activeAnalysis.frameworks.find((f) => f.framework === focusedFramework) ??
      activeAnalysis.frameworks[0] ??
      null
    );
  }, [activeAnalysis, focusedFramework]);

  return (
    <PageShell
      eyebrow="Division 01 · Five-Framework Ethical Reasoning Workspace"
      title="Cognition Lab"
      accent="blue"
      description="Evaluate human and AI decisions across Utilitarian, Deontological, Virtue, Care, and Contextual lenses with conflict telemetry and evidence traceability."
      badge={<VerdictPill status="FOUNDATION" label="5-Framework Engine Active" />}
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Stage: Intake + Saved Analyses */}
        <div className="xl:col-span-5 space-y-6">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="aece-glow-panel p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2">
              <SectionTitle title="Decision Scenario Studio" />
              <div className="inline-flex p-0.5 rounded-lg bg-black/40 border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setMode("ai")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    mode === "ai" ? "bg-blue-500/25 text-blue-200 border border-blue-400/30" : "text-slate-400"
                  }`}
                >
                  AI System
                </button>
                <button
                  type="button"
                  onClick={() => setMode("human")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    mode === "human" ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/30" : "text-slate-400"
                  }`}
                >
                  Human
                </button>
              </div>
            </div>

            <FilterTabs
              value={intakeTab}
              onChange={setIntakeTab}
              className="w-full justify-between"
              options={[
                { value: "scenario", label: "1. Scenario" },
                { value: "evidence", label: "2. Evidence" },
                { value: "frameworks", label: "3. Lenses" },
              ]}
            />

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300"
              >
                {formError}
              </div>
            )}

            {intakeTab === "scenario" && (
              <div className="space-y-4">
                <Field label="Decision Title" htmlFor="cog-title" required>
                  <input
                    id="cog-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Automated Credit Limit Reduction Policy"
                    className="aece-input"
                  />
                </Field>
                <Field label="Scenario & Proposed Action" htmlFor="cog-desc" required>
                  <textarea
                    id="cog-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the context, affected groups, and proposed autonomous or human action..."
                    className="aece-input"
                  />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Decision Owner" htmlFor="cog-owner">
                    <input
                      id="cog-owner"
                      type="text"
                      value={decisionOwner}
                      onChange={(e) => setDecisionOwner(e.target.value)}
                      placeholder="Ethics Committee"
                      className="aece-input"
                    />
                  </Field>
                  <Field label="Linked AI System" htmlFor="cog-sys">
                    <select
                      id="cog-sys"
                      value={linkedSystemId}
                      onChange={(e) => setLinkedSystemId(e.target.value)}
                      className="aece-input"
                    >
                      <option value="">None linked</option>
                      {systems.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.riskTier})
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            )}

            {intakeTab === "evidence" && (
              <div className="space-y-4">
                <Field label="Affected Stakeholders" htmlFor="cog-stake" hint="Comma or newline separated">
                  <textarea
                    id="cog-stake"
                    rows={2}
                    value={stakeholdersText}
                    onChange={(e) => setStakeholdersText(e.target.value)}
                    placeholder="Patients, Attending Physicians, Caregivers"
                    className="aece-input"
                  />
                </Field>
                <Field label="Supporting Evidence & Data" htmlFor="cog-ev" hint="Comma or newline separated">
                  <textarea
                    id="cog-ev"
                    rows={2}
                    value={evidenceText}
                    onChange={(e) => setEvidenceText(e.target.value)}
                    placeholder="Clinical validation report, Fairness parity check"
                    className="aece-input"
                  />
                </Field>
                <Field label="Considered Alternatives" htmlFor="cog-alt">
                  <textarea
                    id="cog-alt"
                    rows={2}
                    value={alternativesText}
                    onChange={(e) => setAlternativesText(e.target.value)}
                    placeholder="Human escalation threshold, Advisory-only mode"
                    className="aece-input"
                  />
                </Field>
                <Field label="Safeguards & Human Oversight" htmlFor="cog-safe">
                  <input
                    id="cog-safe"
                    type="text"
                    value={safeguards}
                    onChange={(e) => setSafeguards(e.target.value)}
                    placeholder="Mandatory clinician sign-off"
                    className="aece-input"
                  />
                </Field>
              </div>
            )}

            {intakeTab === "frameworks" && (
              <div className="space-y-2.5">
                {FRAMEWORK_META.map((fw) => {
                  const Icon = fw.icon;
                  const checked = selectedFrameworks.includes(fw.id);
                  return (
                    <button
                      key={fw.id}
                      type="button"
                      onClick={() => toggleFramework(fw.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        checked ? fw.badgeClass : "bg-white/[0.02] border-white/10 opacity-60"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-white">{fw.label}</p>
                          <p className="text-[11px] opacity-80">{fw.focus}</p>
                        </div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-slate-400">
                {canAuthor
                  ? `${selectedFrameworks.length}/5 lenses selected`
                  : `Role "${activeWs?.role}" is read-only`}
              </span>
              <Button
                type="submit"
                disabled={!canAuthor || createAnalysis.isPending}
                className="bg-gradient-to-r from-blue-600 via-cyan-500 to-violet-600 text-white shadow-[0_8px_24px_-6px_rgba(59,130,246,0.55)]"
              >
                <Play className="w-3.5 h-3.5 mr-1.5" />
                {createAnalysis.isPending ? "Evaluating..." : "Run Ethical Evaluation"}
              </Button>
            </div>
          </form>

          {/* Saved Analyses Archive */}
          <section className="aece-panel p-5 space-y-3 bg-card/80 backdrop-blur-xl">
            <SectionTitle
              title="Saved Cognition Analyses"
              description="Inspect any persisted workspace evaluation."
            />
            {analysesQuery.isLoading ? (
              <LoadingView label="Loading saved analyses..." />
            ) : analysesQuery.error ? (
              <ErrorView
                title="Unable to load saved analyses"
                error={analysesQuery.error}
                onRetry={() => void analysesQuery.refetch()}
              />
            ) : analyses.length === 0 ? (
              <p className="text-xs text-muted-foreground">No saved analyses yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {analyses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void handleLoadAnalysis(a.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                      activeAnalysis?.id === a.id
                        ? "bg-blue-500/15 border-blue-400/40"
                        : "bg-white/[0.02] border-white/10 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        #{a.id} · {a.title}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {format(new Date(a.createdAt), "MMM d, HH:mm")} · {a.mode.toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold text-cyan-300">
                        {loadingDetailId === a.id ? "..." : a.compositeScore.toFixed(1)}
                      </span>
                      <VerdictPill status={a.verdict as VerdictKind} label={a.verdict} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Stage: 5-Framework Analytical Workbench */}
        <div className="xl:col-span-7 space-y-6">
          {!activeAnalysis ? (
            <EmptyView
              icon={<BrainCircuit className="w-6 h-6" />}
              title="Ethical Reasoning Workbench Ready"
              description="Submit a scenario on the left or choose a saved analysis to explore the 5-framework radar, ethical conflict spread, evidence chain, and uncertainty limits."
            />
          ) : (
            <div className="space-y-6">
              {/* Verdict & Radar Overview */}
              <section className="aece-panel p-6 space-y-5 bg-card/85 backdrop-blur-xl">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono text-cyan-400">
                      ANALYSIS #{activeAnalysis.id} · {activeAnalysis.evaluationMethod.toUpperCase()}
                    </span>
                    <h2 className="text-xl font-bold text-white">{activeAnalysis.title}</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="aece-label">Composite Score</p>
                      <p className="text-3xl font-mono font-bold text-cyan-400">
                        {activeAnalysis.compositeScore.toFixed(1)}
                      </p>
                    </div>
                    <VerdictPill
                      status={activeAnalysis.verdict as VerdictKind}
                      label={
                        activeAnalysis.reviewStatus === "OVERRIDDEN" && activeAnalysis.reviewedVerdict
                          ? `${activeAnalysis.reviewedVerdict} (Override)`
                          : activeAnalysis.verdict
                      }
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link href={`/explainability?analysisId=${activeAnalysis.id}`}>
                    <Button type="button" variant="outline" size="sm">
                      Explainability Trace <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </Link>
                  <Link href={`/governance?analysisId=${activeAnalysis.id}`}>
                    <Button type="button" variant="outline" size="sm">
                      Governance Review <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </Link>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  {/* 5-Framework Radar */}
                  <div className="lg:col-span-6 h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData}>
                        <PolarGrid stroke="rgba(255,255,255,0.12)" />
                        <PolarAngleAxis dataKey="framework" tick={{ fill: "#CBD5E1", fontSize: 10 }} />
                        <Radar
                          name="Score"
                          dataKey="score"
                          stroke="#38BDF8"
                          fill="#8B5CF6"
                          fillOpacity={0.38}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0B1120",
                            border: "1px solid rgba(255,255,255,0.15)",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Conflict & Uncertainty Telemetry */}
                  <div className="lg:col-span-6 space-y-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                      <span className="text-slate-400">Framework Conflict Spread</span>
                      <span className="font-mono text-base font-bold text-amber-400">
                        {conflictSpread !== null ? `${conflictSpread} pts` : "—"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                      <span className="text-slate-400">Confidence Level</span>
                      <span className="font-mono font-semibold text-cyan-300">
                        {activeAnalysis.confidenceLevel}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                      <span className="text-slate-400">Human Governance Review</span>
                      <span className="font-mono font-semibold text-white">
                        {activeAnalysis.requiresHumanReview ? "Required" : "Optional"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <p className="aece-label mb-1">Uncertainty &amp; Limitations</p>
                      <p className="text-slate-300 leading-relaxed">
                        {activeAnalysis.uncertaintyNotes}
                      </p>
                    </div>
                  </div>
                </div>

                {activeAnalysis.criticalAlerts && activeAnalysis.criticalAlerts.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 space-y-1">
                    <p className="text-xs font-semibold text-red-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> Critical Safety &amp; Rights Alerts
                    </p>
                    {activeAnalysis.criticalAlerts.map((alert) => (
                      <p key={alert} className="text-xs text-red-200">
                        • {alert}
                      </p>
                    ))}
                  </div>
                )}

                {activeAnalysis.unresolvedConflicts && activeAnalysis.unresolvedConflicts.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-1">
                    <p className="text-xs font-semibold text-amber-300">
                      Unresolved Inter-Framework Conflicts
                    </p>
                    {activeAnalysis.unresolvedConflicts.map((c) => (
                      <p key={c} className="text-xs text-amber-100">
                        • {c}
                      </p>
                    ))}
                  </div>
                )}

                {activeAnalysis.reviews && activeAnalysis.reviews.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/35 space-y-1 text-xs">
                    <p className="font-semibold text-indigo-300">
                      Governance Reviews ({activeAnalysis.reviewStatus})
                    </p>
                    {activeAnalysis.reviews.slice(0, 3).map((rev) => (
                      <p key={rev.id} className="text-slate-200">
                        {rev.reviewerName} ({rev.stance.toUpperCase()}
                        {rev.verdict ? ` → ${rev.verdict}` : ""}): {rev.reason}
                      </p>
                    ))}
                  </div>
                )}
              </section>

              {/* Interactive Five-Framework Reasoning Explorer */}
              <section className="aece-panel p-6 space-y-4 bg-card/85 backdrop-blur-xl">
                <SectionTitle
                  title="Interactive Framework Reasoning Explorer"
                  description="Select any normative framework lens to inspect its principles, benefits, harms, and recommendations."
                />
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {activeAnalysis.frameworks.map((fw) => {
                    const meta = FRAMEWORK_META.find((m) => m.id === fw.framework) ?? FRAMEWORK_META[0];
                    const active = activeFwDetail?.framework === fw.framework;
                    return (
                      <button
                        key={fw.framework}
                        type="button"
                        onClick={() => setFocusedFramework(fw.framework)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? meta.badgeClass
                            : "bg-white/[0.02] border-white/10 hover:bg-white/[0.05]"
                        }`}
                      >
                        <p className="text-[11px] font-semibold capitalize text-white">
                          {fw.framework}
                        </p>
                        <p className="text-lg font-mono font-bold mt-1" style={{ color: meta.colorHex }}>
                          {fw.score.toFixed(1)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {activeFwDetail && (
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3 text-xs">
                    {activeFwDetail.reasoning && (
                      <div className="pb-2 border-b border-white/10">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className="aece-label text-cyan-400">Framework Reasoning</p>
                          {activeFwDetail.outcome && (
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-white">
                              {activeFwDetail.outcome}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-200 leading-relaxed">{activeFwDetail.reasoning}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="aece-label text-emerald-400 mb-1">Benefits &amp; Principles</p>
                        <p className="text-slate-200 leading-relaxed">
                          {[...activeFwDetail.principles, ...activeFwDetail.benefits].join(" · ") ||
                            "None highlighted."}
                        </p>
                      </div>
                      <div>
                        <p className="aece-label text-amber-400 mb-1">Harms &amp; Concerns</p>
                        <p className="text-slate-200 leading-relaxed">
                          {[...activeFwDetail.harms, ...activeFwDetail.concerns].join(" · ") ||
                            "No major harms flagged."}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                      <div>
                        <p className="aece-label text-cyan-400 mb-1">Recommendations</p>
                        <p className="text-slate-300">
                          {activeFwDetail.recommendations.join(" · ") || "None."}
                        </p>
                      </div>
                      <div>
                        <p className="aece-label text-rose-400 mb-1">Missing Evidence</p>
                        <p className="text-slate-300">
                          {activeFwDetail.missingEvidence.join(" · ") || "No gaps identified."}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
