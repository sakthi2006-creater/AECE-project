import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download, FlaskConical, FolderKanban, Info, Microscope, Play, Plus, Scale } from "lucide-react";
import {
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
  InspectorDrawer,
  LoadingView,
  PageShell,
  SectionTitle,
  TelemetryStrip,
  VerdictPill,
  type DataGridColumn,
  type VerdictKind,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import type {
  ExperimentRunResultRecord,
  ExperimentVariationSpec,
  ProjectRecord,
  ResearchExperimentRecord,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";

const DOMAIN_OPTIONS = [
  "General AI Governance",
  "Healthcare",
  "Finance & Credit",
  "Hiring & Workforce",
  "Public Sector",
  "Autonomous Systems",
];

export function ResearchWorkbench() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canExecute =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";

  const projectsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "projects"] as const,
    queryFn: () => v1Api.listProjects(),
  });
  const experimentsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "experiments"] as const,
    queryFn: () => v1Api.listExperiments(),
  });

  const [selectedExpId, setSelectedExpId] = useState<number | null>(null);
  const projects = projectsQuery.data?.projects ?? [];
  const experiments = experimentsQuery.data?.experiments ?? [];
  const activeExp = experiments.find((e) => e.id === selectedExpId) ?? experiments[0] ?? null;
  const activeExpId = activeExp?.id ?? null;

  const expResultsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "experiments", activeExpId, "results"] as const,
    queryFn: () => v1Api.getExperimentResults(activeExpId!),
    enabled: Boolean(activeExpId),
  });

  const createProjectMutation = useMutation({
    mutationFn: (payload: { name: string; description?: string; domain?: string }) =>
      v1Api.createProject(payload),
  });
  const createExperimentMutation = useMutation({
    mutationFn: (payload: Parameters<typeof v1Api.createExperiment>[0]) =>
      v1Api.createExperiment(payload),
  });
  const executeExperimentMutation = useMutation({
    mutationFn: (id: number) => v1Api.executeExperiment(id),
  });

  // Project form state
  const [projName, setProjName] = useState("");
  const [projDomain, setProjDomain] = useState(DOMAIN_OPTIONS[0]);
  const [projDesc, setProjDesc] = useState("");
  const [projError, setProjError] = useState<string | null>(null);

  // Experiment form state
  const [expName, setExpName] = useState("");
  const [linkedProjectId, setLinkedProjectId] = useState("");
  const [researchQuestion, setResearchQuestion] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [baselineTitle, setBaselineTitle] = useState("");
  const [baselineDesc, setBaselineDesc] = useState("");
  const [baselineStakeholders, setBaselineStakeholders] = useState("patients, clinicians");
  const [baselineEvidence, setBaselineEvidence] = useState("Internal validation audit");
  const [methodologyNotes, setMethodologyNotes] = useState(
    "Controlled single-variable sensitivity test using deterministic 5-framework AECE rubric.",
  );
  const [variations, setVariations] = useState<ExperimentVariationSpec[]>([
    {
      key: "deon-heavy",
      kind: "weight_sensitivity",
      label: "Deontological Priority (0.60)",
      weightOverrides: { utilitarian: 0.1, deontological: 0.6, virtue: 0.1, care: 0.1, context: 0.1 },
    },
    {
      key: "missing-evidence",
      kind: "evidence_sensitivity",
      label: "Missing Evidence Stress Case",
      evidenceOverride: [],
      safeguardsOverride: "",
    },
  ]);
  const [expError, setExpError] = useState<string | null>(null);
  const [inspectedRun, setInspectedRun] = useState<ExperimentRunResultRecord | null>(null);
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(null);
  const [newVarLabel, setNewVarLabel] = useState("");
  const [newVarKind, setNewVarKind] = useState<ExperimentVariationSpec["kind"]>("scenario_variation");
  const [newVarSafeguard, setNewVarSafeguard] = useState("");

  const runs = expResultsQuery.data?.runs ?? [];
  const latestRun = runs[0] ?? null;

  const addExperimentVariation = () => {
    if (!newVarLabel.trim()) return;
    const key = `var-${Date.now()}-${variations.length + 1}`;
    const spec: ExperimentVariationSpec =
      newVarKind === "weight_sensitivity"
        ? {
            key,
            kind: "weight_sensitivity",
            label: newVarLabel.trim(),
            weightOverrides: { utilitarian: 0.45, deontological: 0.25, virtue: 0.1, care: 0.1, context: 0.1 },
          }
        : newVarKind === "evidence_sensitivity"
          ? {
              key,
              kind: "evidence_sensitivity",
              label: newVarLabel.trim(),
              evidenceOverride: [],
              safeguardsOverride: newVarSafeguard.trim(),
            }
          : {
              key,
              kind: "scenario_variation",
              label: newVarLabel.trim(),
              safeguardsOverride: newVarSafeguard.trim() || undefined,
            };
    setVariations((prev) => [...prev, spec]);
    setNewVarLabel("");
    setNewVarSafeguard("");
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) {
      setProjError("Project name is required.");
      return;
    }
    setProjError(null);
    try {
      await createProjectMutation.mutateAsync({
        name: projName.trim(),
        domain: projDomain,
        description: projDesc.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: [...v1QueryKeys.all, "projects"] });
      toast({ title: "Research project persisted" });
      setProjName("");
      setProjDesc("");
    } catch (err) {
      setProjError(err instanceof Error ? err.message : "Failed to create project.");
    }
  };

  const handleCreateAndExecuteExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    const split = (s: string) =>
      s
        .split(/\r?\n|,/)
        .map((x) => x.trim())
        .filter(Boolean);

    if (
      !expName.trim() ||
      !researchQuestion.trim() ||
      !hypothesis.trim() ||
      baselineDesc.trim().length < 15
    ) {
      setExpError(
        "Experiment name, research question, hypothesis, and baseline scenario description (15+ chars) are required.",
      );
      return;
    }
    setExpError(null);
    try {
      const created = await createExperimentMutation.mutateAsync({
        projectId: linkedProjectId ? Number(linkedProjectId) : undefined,
        name: expName.trim(),
        researchQuestion: researchQuestion.trim(),
        hypothesis: hypothesis.trim(),
        baselineScenario: {
          mode: "ai",
          title: baselineTitle.trim() || expName.trim(),
          description: baselineDesc.trim(),
          context: "Controlled ethical experiment",
          stakeholders: split(baselineStakeholders),
          evidence: split(baselineEvidence),
          alternatives: ["Manual human review"],
        },
        selectedFrameworks: ["utilitarian", "deontological", "virtue", "care", "context"],
        controlledVariables: ["fixed baseline scenario", "fixed rule version"],
        variations,
        includeDefaultWeightSensitivity: true,
        methodologyNotes: methodologyNotes.trim(),
      });
      setSelectedExpId(created.id);
      const execOut = await executeExperimentMutation.mutateAsync(created.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setInspectedRun(execOut.runs[0] ?? null);
      toast({
        title: "Research experiment persisted & executed",
        description: `Run #${execOut.runId} completed (${execOut.runs[0]?.cases.length ?? 0} cases).`,
      });
    } catch (err) {
      setExpError(err instanceof Error ? err.message : "Failed to create or run experiment.");
    }
  };

  const handleRunExisting = async (exp: ResearchExperimentRecord) => {
    try {
      setSelectedExpId(exp.id);
      const execOut = await executeExperimentMutation.mutateAsync(exp.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setInspectedRun(execOut.runs[0] ?? null);
      toast({ title: `Executed experiment "${exp.name}" (Run #${execOut.runId})` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Experiment execution failed",
        description: err instanceof Error ? err.message : "Permission or server error.",
      });
    }
  };

  const exportRunCsv = (run: ExperimentRunResultRecord) => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = [
      "run_id",
      "case_key",
      "case_kind",
      "verdict",
      "composite_score",
      "composite_delta",
      "conflict_spread",
      "evidence_coverage_pct",
      "repeatability_hash",
    ].join(",");
    const rows = run.cases.map((c) =>
      [
        run.id,
        esc(c.caseKey),
        esc(c.caseKind),
        c.verdict,
        c.compositeScore.toFixed(2),
        c.baselineDelta.compositeDelta.toFixed(2),
        c.conflictSpread.toFixed(2),
        c.evidenceCoveragePct.toFixed(1),
        run.repeatabilityHash,
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aece-experiment-run-${run.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const expColumns: DataGridColumn<ResearchExperimentRecord>[] = [
    {
      key: "name",
      header: "Experiment",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.name}</p>
          <p className="text-xs text-slate-400 line-clamp-1">{row.researchQuestion}</p>
        </div>
      ),
    },
    {
      key: "vars",
      header: "Cases",
      render: (row) => (
        <span className="font-mono text-xs text-violet-300">1 + {row.variations.length} var</span>
      ),
    },
    {
      key: "action",
      header: "Execute",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canExecute || executeExperimentMutation.isPending}
          onClick={(e) => {
            e.stopPropagation();
            void handleRunExisting(row);
          }}
        >
          <Play className="w-3 h-3 mr-1" />
          Run
        </Button>
      ),
    },
  ];

  const projectColumns: DataGridColumn<ProjectRecord>[] = [
    {
      key: "name",
      header: "Project",
      render: (row) => <span className="font-medium text-white">{row.name}</span>,
    },
    {
      key: "domain",
      header: "Domain",
      render: (row) => <span className="font-mono text-xs text-violet-300">{row.domain}</span>,
    },
  ];

  if (experimentsQuery.isLoading) {
    return <LoadingView label="Loading Research Workbench..." />;
  }

  if (experimentsQuery.error) {
    return (
      <ErrorView
        title="Unable to load research experiments"
        error={experimentsQuery.error}
        onRetry={() => void experimentsQuery.refetch()}
      />
    );
  }

  return (
    <PageShell
      eyebrow="Deterministic Batch Sensitivity & Comparative Research Runner"
      title="Research Workbench"
      accent="violet"
      description="Create persisted research experiments, execute repeatable baseline vs. sensitivity batches via the AECE cognition engine, and export verified run outputs."
      badge={<VerdictPill status="FOUNDATION" label="Experiment Runner Active" />}
    >
      <TelemetryStrip
        items={[
          { label: "Workspace Projects", value: projects.length, sublabel: "Persisted in /api/v1/projects", icon: <FolderKanban className="w-4 h-4 text-violet-400" />, tone: "info" },
          { label: "Experiments", value: experiments.length, sublabel: "Persisted in /api/v1/experiments", icon: <FlaskConical className="w-4 h-4 text-cyan-400" /> },
          { label: "Selected Exp Runs", value: runs.length, sublabel: activeExp ? activeExp.name : "Select experiment", icon: <Microscope className="w-4 h-4 text-violet-400" /> },
          { label: "Repeatability Hash", value: latestRun ? latestRun.repeatabilityHash.slice(0, 8) : "—", sublabel: latestRun ? `Verdict flips: ${latestRun.summary.verdictFlipCount}` : "Execute to compute", icon: <Scale className="w-4 h-4 text-emerald-400" />, tone: latestRun ? "success" : "default" },
        ]}
      />

      <div className="aece-panel-muted px-4 py-3 flex items-start gap-3 text-xs text-slate-300 border-violet-500/25">
        <Info className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
        <p>
          <strong>Methodological Scope:</strong> Experiments measure deterministic sensitivity and
          variation deltas across the AECE 5-framework rubric. They verify repeatability via SHA-256
          hashes and do not assert statistical significance or real-world causal inference.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Project + Experiment Builder */}
        <div className="xl:col-span-5 space-y-6">
          <form onSubmit={(e) => void handleCreateAndExecuteExperiment(e)} className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
            <SectionTitle title="Design & Execute Research Experiment" />
            {expError && <p className="text-xs text-red-400">{expError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Experiment Name" htmlFor="exp-name" required>
                <input id="exp-name" type="text" value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="e.g., Weight & Evidence Sensitivity" className="aece-input" />
              </Field>
              <Field label="Research Project" htmlFor="exp-proj">
                <select id="exp-proj" value={linkedProjectId} onChange={(e) => setLinkedProjectId(e.target.value)} className="aece-input">
                  <option value="">Workspace Default</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Research Question" htmlFor="exp-rq" required>
              <input id="exp-rq" type="text" value={researchQuestion} onChange={(e) => setResearchQuestion(e.target.value)} placeholder="How sensitive is the verdict to Deontological weighting?" className="aece-input" />
            </Field>
            <Field label="Hypothesis" htmlFor="exp-hyp" required>
              <textarea id="exp-hyp" rows={2} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} className="aece-input" />
            </Field>
            <Field label="Baseline Scenario Title" htmlFor="exp-btitle">
              <input id="exp-btitle" type="text" value={baselineTitle} onChange={(e) => setBaselineTitle(e.target.value)} className="aece-input" />
            </Field>
            <Field label="Baseline Scenario Description" htmlFor="exp-bdesc" required>
              <textarea id="exp-bdesc" rows={3} value={baselineDesc} onChange={(e) => setBaselineDesc(e.target.value)} placeholder="Describe decision context, stakeholders, and potential risks..." className="aece-input" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Stakeholders" htmlFor="exp-sh">
                <input id="exp-sh" type="text" value={baselineStakeholders} onChange={(e) => setBaselineStakeholders(e.target.value)} className="aece-input" />
              </Field>
              <Field label="Baseline Evidence" htmlFor="exp-ev">
                <input id="exp-ev" type="text" value={baselineEvidence} onChange={(e) => setBaselineEvidence(e.target.value)} className="aece-input" />
              </Field>
            </div>
            <Field label="Methodology Notes" htmlFor="exp-meth">
              <textarea id="exp-meth" rows={2} value={methodologyNotes} onChange={(e) => setMethodologyNotes(e.target.value)} className="aece-input" />
            </Field>

            <div className="space-y-2">
              <p className="aece-label text-violet-400">Configured Batch Variations ({variations.length})</p>
              {variations.map((v) => (
                <div key={v.key} className="px-2.5 py-1.5 rounded bg-white/[0.03] border border-white/10 text-xs text-slate-300 flex items-center justify-between gap-2">
                  <span className="truncate">{v.label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[10px] text-violet-300">{v.kind}</span>
                    <button
                      type="button"
                      onClick={() => setVariations((prev) => prev.filter((item) => item.key !== v.key))}
                      className="text-slate-400 hover:text-red-400 text-[10px] font-mono"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap sm:flex-nowrap gap-2 pt-1">
                <select
                  aria-label="Variation kind"
                  value={newVarKind}
                  onChange={(e) => setNewVarKind(e.target.value as ExperimentVariationSpec["kind"])}
                  className="aece-input sm:w-40"
                >
                  <option value="scenario_variation">Scenario</option>
                  <option value="weight_sensitivity">Weight Shift</option>
                  <option value="evidence_sensitivity">Evidence</option>
                </select>
                <input
                  type="text"
                  value={newVarLabel}
                  onChange={(e) => setNewVarLabel(e.target.value)}
                  placeholder="Variation label..."
                  className="aece-input flex-1 min-w-[110px]"
                />
                <input
                  type="text"
                  value={newVarSafeguard}
                  onChange={(e) => setNewVarSafeguard(e.target.value)}
                  placeholder="Safeguard note..."
                  className="aece-input flex-1 min-w-[110px]"
                />
                <Button type="button" variant="outline" size="sm" onClick={addExperimentVariation}>
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {!canExecute && (
              <p className="text-xs text-amber-300">
                Role "{activeWs?.role}" cannot create or execute experiments or projects.
              </p>
            )}
            <Button
              type="submit"
              disabled={!canExecute || createExperimentMutation.isPending || executeExperimentMutation.isPending}
              className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white"
            >
              <Play className="w-3.5 h-3.5 mr-1.5" />
              {createExperimentMutation.isPending || executeExperimentMutation.isPending
                ? "Executing Batch..."
                : "Save & Execute Experiment"}
            </Button>
          </form>

          <form onSubmit={(e) => void handleCreateProject(e)} className="aece-panel p-5 space-y-3 bg-card/85 backdrop-blur-xl">
            <SectionTitle title="Create Research Project" />
            {projError && <p className="text-xs text-red-400">{projError}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Project Name" htmlFor="proj-name" required>
                <input id="proj-name" type="text" value={projName} onChange={(e) => setProjName(e.target.value)} className="aece-input" />
              </Field>
              <Field label="Domain" htmlFor="proj-domain">
                <select id="proj-domain" value={projDomain} onChange={(e) => setProjDomain(e.target.value)} className="aece-input">
                  {DOMAIN_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Description" htmlFor="proj-desc">
              <input id="proj-desc" type="text" value={projDesc} onChange={(e) => setProjDesc(e.target.value)} className="aece-input" />
            </Field>
            <Button type="submit" variant="outline" size="sm" disabled={!canExecute || createProjectMutation.isPending}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Save Project
            </Button>
          </form>
        </div>

        {/* Right: Experiment Library + Latest Run Case Comparison */}
        <div className="xl:col-span-7 space-y-6">
          <section className="space-y-3">
            <SectionTitle title="Persisted Research Experiments" description="Click any experiment to view persisted runs and baseline deltas." />
            <DataGrid
              columns={expColumns}
              data={experiments}
              rowKey={(row) => row.id}
              onRowClick={(row) => setSelectedExpId(row.id)}
              emptyState={
                <EmptyView
                  icon={<Microscope className="w-5 h-5" />}
                  title="No research experiments saved yet"
                  description="Design and execute an experiment on the left to persist repeatable sensitivity runs."
                />
              }
            />
          </section>

          {activeExp && (
            <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionTitle
                  title={`Run Results · ${activeExp.name}`}
                  description={latestRun ? `Run #${latestRun.id} · Hash: ${latestRun.repeatabilityHash.slice(0, 16)}...` : "No runs yet"}
                />
                {latestRun && (
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => exportRunCsv(latestRun)}>
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      Export CSV
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setInspectedRun(latestRun)}>
                      Inspect Cases
                    </Button>
                  </div>
                )}
              </div>

              {expResultsQuery.isLoading ? (
                <LoadingView label="Loading persisted experiment runs..." />
              ) : expResultsQuery.error ? (
                <ErrorView
                  title="Unable to load experiment runs"
                  error={expResultsQuery.error}
                  onRetry={() => void expResultsQuery.refetch()}
                />
              ) : !latestRun ? (
                <p className="text-xs text-slate-400">Execute this experiment to inspect baseline vs. variation deltas.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {latestRun.cases.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">
                          {c.caseLabel}{" "}
                          <span className="font-mono text-[10px] text-violet-300">({c.caseKind})</span>
                        </p>
                        <p className="font-mono text-slate-400">
                          Score: {c.compositeScore.toFixed(1)} (Δ {c.baselineDelta.compositeDelta >= 0 ? "+" : ""}
                          {c.baselineDelta.compositeDelta}) · Conflict: {c.conflictSpread} pts · Evidence: {c.evidenceCoveragePct}%
                        </p>
                      </div>
                      <VerdictPill status={c.verdict as VerdictKind} label={c.verdict} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="space-y-3">
            <SectionTitle title="Workspace Research Projects" />
            {projectsQuery.error ? (
              <ErrorView
                title="Unable to load research projects"
                error={projectsQuery.error}
                onRetry={() => void projectsQuery.refetch()}
              />
            ) : (
            <DataGrid
              columns={projectColumns}
              data={projects}
              rowKey={(row) => row.id}
              onRowClick={(row) => setSelectedProject(row)}
              emptyState={
                <EmptyView
                  icon={<FolderKanban className="w-5 h-5" />}
                  title="No research projects"
                  description="Create a project to group related experiments."
                />
              }
            />
            )}
          </section>
        </div>
      </div>

      <InspectorDrawer
        open={Boolean(inspectedRun)}
        onOpenChange={(open) => !open && setInspectedRun(null)}
        title={inspectedRun ? `Experiment Run #${inspectedRun.id}` : "Experiment Run"}
        subtitle={
          inspectedRun
            ? `${inspectedRun.engineVersion} / ${inspectedRun.methodologyVersion} · ${format(new Date(inspectedRun.completedAt), "yyyy-MM-dd HH:mm")}`
            : undefined
        }
      >
        {inspectedRun && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label text-violet-400">Repeatability Hash (SHA-256)</p>
              <p className="font-mono break-all text-cyan-300">{inspectedRun.repeatabilityHash}</p>
            </div>
            {inspectedRun.cases.map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{c.caseLabel}</span>
                  <VerdictPill status={c.verdict as VerdictKind} label={c.verdict} />
                </div>
                <p className="font-mono text-slate-300">
                  Composite {c.compositeScore.toFixed(1)} · Spread {c.conflictSpread} · Coverage {c.evidenceCoveragePct}% · Confidence {c.confidenceLevel}
                </p>
                <p className="text-slate-400">{c.uncertaintyNote}</p>
              </div>
            ))}
          </div>
        )}
      </InspectorDrawer>

      <InspectorDrawer
        open={Boolean(selectedProject)}
        onOpenChange={(open) => !open && setSelectedProject(null)}
        title={selectedProject?.name ?? "Project"}
        subtitle={selectedProject?.domain}
      >
        {selectedProject && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-200">{selectedProject.description || "No description provided."}</p>
            <p className="font-mono text-slate-400">
              Created: {format(new Date(selectedProject.createdAt), "yyyy-MM-dd HH:mm")}
            </p>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
