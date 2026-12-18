import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, FlaskConical, Info, Layers, Play, Plus, Users } from "lucide-react";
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
  PerspectiveRoleId,
  SimulationRunRecord,
  SimulationScenarioRecord,
  SimulationVariationSpec,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";

const ALL_PERSPECTIVES: Array<{ id: PerspectiveRoleId; label: string }> = [
  { id: "decision-maker", label: "Decision-Maker" },
  { id: "affected-advocate", label: "Affected Advocate" },
  { id: "vulnerable-advocate", label: "Vulnerable-Group Advocate" },
  { id: "rights-reviewer", label: "Rights & Duty Reviewer" },
  { id: "risk-assessor", label: "Risk Assessor" },
  { id: "governance-auditor", label: "Governance Auditor" },
];

const TEMPLATES = [
  {
    name: "Emergency Triage Capacity Surge",
    description:
      "Evaluate an automated clinical triage prioritization model delaying non-critical elderly care under 40% ER capacity surge.",
    context: "Emergency department resource allocation",
    stakeholders: "elderly patients, emergency physicians, triage nurses",
    evidence: "Q3 clinical capacity audit, historical triage latency dataset",
    benefits: "Maintains rapid response for highest-acuity trauma cases",
    harms: "Risk of delayed urgent intervention for elderly patients",
    safeguards: "",
    assumptions: "ER capacity drops 40% during surge; physician override available within 10 mins",
    variations: [
      {
        key: "with-clinician-safeguard",
        label: "With Mandatory Clinician Sign-off",
        safeguardsOverride: "Mandatory attending physician review and appeal for all elderly deferrals",
        evidenceAdded: ["Physician sign-off audit protocol"],
      },
    ],
  },
  {
    name: "Credit Underwriting Shock",
    description:
      "Automated credit underwriting threshold adjustment during regional unemployment spike.",
    context: "Consumer lending governance",
    stakeholders: "loan applicants, small business owners, underwriters",
    evidence: "Regional default benchmark, fairness parity screening",
    benefits: "Preserves portfolio solvency",
    harms: "Disproportionate rejection of lower-income applicants",
    safeguards: "Human underwriter escalation on borderline scores",
    assumptions: "Unemployment increases 3.5% across two quarters",
    variations: [
      {
        key: "remove-human-appeal",
        label: "Without Human Appeal Safeguard",
        safeguardsOverride: "",
        descriptionAppend: "Remove human appeal window and apply fully automated denial without consent.",
      },
    ],
  },
];

export function SimulationLab() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canExecute =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";

  const simulationsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "simulations"] as const,
    queryFn: () => v1Api.listSimulations(),
  });
  const systemsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems"] as const,
    queryFn: () => v1Api.listAiSystems(),
  });

  const [selectedScenarioId, setSelectedScenarioId] = useState<number | null>(null);
  const simulations = simulationsQuery.data?.simulations ?? [];
  const selectedScenario =
    simulations.find((s) => s.id === selectedScenarioId) ?? simulations[0] ?? null;
  const activeScenarioId = selectedScenario?.id ?? null;

  const resultsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "simulations", activeScenarioId, "results"] as const,
    queryFn: () => v1Api.getSimulationResults(activeScenarioId!),
    enabled: Boolean(activeScenarioId),
  });

  const createMutation = useMutation({
    mutationFn: (body: Parameters<typeof v1Api.createSimulation>[0]) => v1Api.createSimulation(body),
  });

  const executeMutation = useMutation({
    mutationFn: (id: number) => v1Api.executeSimulation(id),
  });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [decisionContext, setDecisionContext] = useState("");
  const [mode, setMode] = useState<"ai" | "human">("ai");
  const [linkedSystemId, setLinkedSystemId] = useState("");
  const [stakeholders, setStakeholders] = useState("");
  const [evidence, setEvidence] = useState("");
  const [benefits, setBenefits] = useState("");
  const [potentialHarms, setPotentialHarms] = useState("");
  const [safeguards, setSafeguards] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [perspectives, setPerspectives] = useState<PerspectiveRoleId[]>([
    "decision-maker",
    "vulnerable-advocate",
    "rights-reviewer",
    "risk-assessor",
    "governance-auditor",
  ]);
  const [variations, setVariations] = useState<SimulationVariationSpec[]>([]);
  const [varLabel, setVarLabel] = useState("");
  const [varSafeguard, setVarSafeguard] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [inspectedRun, setInspectedRun] = useState<SimulationRunRecord | null>(null);

  const runs = resultsQuery.data?.runs ?? [];
  const latestRun = runs[0] ?? null;

  const loadTemplate = (t: (typeof TEMPLATES)[number]) => {
    setName(t.name);
    setDescription(t.description);
    setDecisionContext(t.context);
    setStakeholders(t.stakeholders);
    setEvidence(t.evidence);
    setBenefits(t.benefits);
    setPotentialHarms(t.harms);
    setSafeguards(t.safeguards);
    setAssumptions(t.assumptions);
    setVariations(t.variations);
    setFormError(null);
  };

  const togglePerspective = (id: PerspectiveRoleId) => {
    setPerspectives((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((p) => p !== id)
          : prev
        : [...prev, id],
    );
  };

  const addVariation = () => {
    if (!varLabel.trim()) return;
    setVariations((prev) => [
      ...prev,
      {
        key: `var-${prev.length + 1}`,
        label: varLabel.trim(),
        safeguardsOverride: varSafeguard.trim() || undefined,
      },
    ]);
    setVarLabel("");
    setVarSafeguard("");
  };

  const handleSaveAndRun = async (e: React.FormEvent) => {
    e.preventDefault();
    const split = (s: string) =>
      s
        .split(/\r?\n|,/)
        .map((x) => x.trim())
        .filter(Boolean);

    const shList = split(stakeholders);
    if (!name.trim() || description.trim().length < 15 || !decisionContext.trim() || shList.length === 0) {
      setFormError(
        "Name, description (15+ chars), decision context, and at least one stakeholder are required.",
      );
      return;
    }
    setFormError(null);
    try {
      const created = await createMutation.mutateAsync({
        aiSystemId: linkedSystemId ? Number(linkedSystemId) : undefined,
        name: name.trim(),
        description: description.trim(),
        decisionContext: decisionContext.trim(),
        mode,
        benefits: benefits.trim() || undefined,
        potentialHarms: potentialHarms.trim() || undefined,
        safeguards: safeguards.trim() || undefined,
        stakeholders: shList,
        evidence: split(evidence),
        selectedFrameworks: ["utilitarian", "deontological", "virtue", "care", "context"],
        assumptions: split(assumptions),
        perspectives,
        variations,
      });
      setSelectedScenarioId(created.id);
      const execOut = await executeMutation.mutateAsync(created.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setInspectedRun(execOut.runs[0] ?? null);
      toast({
        title: "Simulation persisted & executed deterministically",
        description: `Run #${execOut.runId} saved with ${execOut.runs[0]?.results.length ?? 0} variant evaluation(s).`,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save or execute simulation.");
    }
  };

  const handleExecuteExisting = async (scenario: SimulationScenarioRecord) => {
    try {
      setSelectedScenarioId(scenario.id);
      const execOut = await executeMutation.mutateAsync(scenario.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setInspectedRun(execOut.runs[0] ?? null);
      toast({ title: `Executed simulation "${scenario.name}" (Run #${execOut.runId})` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Simulation execution failed",
        description: err instanceof Error ? err.message : "Permission or server error.",
      });
    }
  };

  const scenarioColumns: DataGridColumn<SimulationScenarioRecord>[] = [
    {
      key: "name",
      header: "Scenario",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.name}</p>
          <p className="text-xs text-slate-400">
            {row.decisionContext} · {row.variations.length} variation(s)
          </p>
        </div>
      ),
    },
    {
      key: "perspectives",
      header: "Perspectives",
      render: (row) => (
        <span className="font-mono text-xs text-violet-300">{row.perspectives.length} roles</span>
      ),
    },
    {
      key: "action",
      header: "Run",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canExecute || executeMutation.isPending}
          onClick={(e) => {
            e.stopPropagation();
            void handleExecuteExisting(row);
          }}
        >
          <Play className="w-3 h-3 mr-1" />
          Execute
        </Button>
      ),
    },
  ];

  if (simulationsQuery.isLoading) {
    return <LoadingView label="Loading Simulation Lab..." />;
  }

  if (simulationsQuery.error) {
    return (
      <ErrorView
        title="Unable to load simulation scenarios"
        error={simulationsQuery.error}
        onRetry={() => void simulationsQuery.refetch()}
      />
    );
  }

  return (
    <PageShell
      eyebrow="Division 06 · Deterministic Scenario & Perspective Execution Engine"
      title="Simulation Lab"
      accent="violet"
      description="Create persisted scenarios, bind computational stakeholder perspectives, and execute deterministic baseline vs. variation evaluations."
      badge={<VerdictPill status="FOUNDATION" label="Deterministic Engine Active" />}
    >
      <TelemetryStrip
        items={[
          { label: "Saved Scenarios", value: simulations.length, sublabel: "Persisted in /api/v1/simulations", icon: <FlaskConical className="w-4 h-4 text-violet-400" />, tone: "info" },
          { label: "Active Perspectives", value: perspectives.length, sublabel: "Computational evaluation roles", icon: <Users className="w-4 h-4 text-cyan-400" /> },
          { label: "Selected Runs", value: runs.length, sublabel: selectedScenario ? selectedScenario.name : "Select scenario", icon: <Layers className="w-4 h-4 text-violet-400" /> },
          { label: "Latest Verdict", value: latestRun?.results[0]?.verdict ?? "—", sublabel: latestRun ? `Composite ${latestRun.results[0]?.compositeScore.toFixed(1)}` : "Execute to generate", tone: latestRun ? "success" : "default" },
        ]}
      />

      <div className="aece-panel-muted px-4 py-3 flex items-start gap-3 text-xs text-slate-300 border-violet-500/25">
        <Info className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
        <p>
          <strong>Methodological Disclosure:</strong> Outputs are deterministic scenario-analysis
          evaluations computed from configured assumptions and AECE rubric rules; they are not
          probabilistic predictions of real-world events, and evaluation roles are computational
          evaluators rather than autonomous conscious agents.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Scenario Builder */}
        <form onSubmit={(e) => void handleSaveAndRun(e)} className="xl:col-span-5 aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <SectionTitle title="Configure & Execute Scenario" />
            <div className="flex gap-1.5">
              {TEMPLATES.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => loadTemplate(t)}
                  className="text-[11px] px-2 py-1 rounded bg-violet-500/15 border border-violet-500/30 text-violet-300 hover:bg-violet-500/25"
                >
                  {t.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300">
              {formError}
            </div>
          )}

          <Field label="Scenario Name" htmlFor="sim-name" required>
            <input id="sim-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="aece-input" />
          </Field>
          <Field label="Scenario Description" htmlFor="sim-desc" required>
            <textarea id="sim-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="aece-input" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Decision Context" htmlFor="sim-ctx" required>
              <input id="sim-ctx" type="text" value={decisionContext} onChange={(e) => setDecisionContext(e.target.value)} className="aece-input" />
            </Field>
            <Field label="Stakeholders" htmlFor="sim-sh" required>
              <input id="sim-sh" type="text" value={stakeholders} onChange={(e) => setStakeholders(e.target.value)} placeholder="comma separated" className="aece-input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Evidence" htmlFor="sim-ev">
              <input id="sim-ev" type="text" value={evidence} onChange={(e) => setEvidence(e.target.value)} className="aece-input" />
            </Field>
            <Field label="Safeguards" htmlFor="sim-safe">
              <input id="sim-safe" type="text" value={safeguards} onChange={(e) => setSafeguards(e.target.value)} className="aece-input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Expected Benefits" htmlFor="sim-ben">
              <input id="sim-ben" type="text" value={benefits} onChange={(e) => setBenefits(e.target.value)} placeholder="Service improvement..." className="aece-input" />
            </Field>
            <Field label="Potential Harms" htmlFor="sim-harm">
              <input id="sim-harm" type="text" value={potentialHarms} onChange={(e) => setPotentialHarms(e.target.value)} placeholder="Disparate impact risk..." className="aece-input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Decision Mode" htmlFor="sim-mode">
              <select id="sim-mode" value={mode} onChange={(e) => setMode(e.target.value as "ai" | "human")} className="aece-input">
                <option value="ai">AI System</option>
                <option value="human">Human Decision</option>
              </select>
            </Field>
            <Field label="Linked AI System" htmlFor="sim-sys">
              <select id="sim-sys" value={linkedSystemId} onChange={(e) => setLinkedSystemId(e.target.value)} className="aece-input">
                <option value="">None linked</option>
                {(systemsQuery.data?.systems ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Assumptions" htmlFor="sim-assump">
            <input id="sim-assump" type="text" value={assumptions} onChange={(e) => setAssumptions(e.target.value)} placeholder="Comma-separated scenario assumptions" className="aece-input" />
          </Field>

          <div className="space-y-2 pt-1">
            <p className="aece-label text-violet-400">Perspective Evaluators ({perspectives.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PERSPECTIVES.map((p) => {
                const active = perspectives.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePerspective(p.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                      active
                        ? "bg-violet-500/20 border-violet-400/50 text-violet-200"
                        : "bg-white/[0.02] border-white/10 text-slate-400"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="aece-label text-cyan-400">Scenario Variations ({variations.length})</p>
            {variations.map((v) => (
              <div key={v.key} className="px-2.5 py-1.5 rounded bg-white/[0.03] border border-white/10 text-xs text-slate-200 flex items-center justify-between gap-2">
                <span className="truncate">
                  {v.label} {v.safeguardsOverride ? `· Safeguard: ${v.safeguardsOverride}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setVariations((prev) => prev.filter((item) => item.key !== v.key))}
                  className="text-slate-400 hover:text-red-400 shrink-0 text-[11px] font-mono"
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={varLabel}
                onChange={(e) => setVarLabel(e.target.value)}
                placeholder="Variation label..."
                className="aece-input flex-1 min-w-[120px]"
              />
              <input
                type="text"
                value={varSafeguard}
                onChange={(e) => setVarSafeguard(e.target.value)}
                placeholder="Safeguard override..."
                className="aece-input flex-1 min-w-[120px]"
              />
              <Button type="button" variant="outline" size="icon" onClick={addVariation} aria-label="Add variation">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {!canExecute && (
            <p className="text-xs text-amber-300">
              Role "{activeWs?.role}" cannot create or execute simulations.
            </p>
          )}
          <Button
            type="submit"
            disabled={!canExecute || createMutation.isPending || executeMutation.isPending}
            className="w-full bg-gradient-to-r from-violet-600 to-purple-600 text-white"
          >
            <Play className="w-3.5 h-3.5 mr-1.5" />
            {createMutation.isPending || executeMutation.isPending
              ? "Persisting & Executing..."
              : "Save & Execute Simulation"}
          </Button>
        </form>

        {/* Right: Persisted Scenarios & Latest Run Comparison */}
        <div className="xl:col-span-7 space-y-6">
          <section className="space-y-3">
            <SectionTitle title="Persisted Simulation Scenarios" description="Click any scenario to load its persisted execution runs." />
            <DataGrid
              columns={scenarioColumns}
              data={simulations}
              rowKey={(row) => row.id}
              onRowClick={(row) => setSelectedScenarioId(row.id)}
              emptyState={
                <EmptyView
                  icon={<FlaskConical className="w-5 h-5" />}
                  title="No saved simulation scenarios"
                  description="Create and execute a scenario on the left to persist deterministic runs."
                />
              }
            />
          </section>

          {selectedScenario && (
            <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <SectionTitle
                  title={`Execution Runs · ${selectedScenario.name}`}
                  description={`${runs.length} persisted run(s)`}
                />
                {latestRun && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setInspectedRun(latestRun)}>
                    Inspect Latest Run
                  </Button>
                )}
              </div>

              {resultsQuery.isLoading ? (
                <LoadingView label="Loading persisted runs..." />
              ) : resultsQuery.error ? (
                <ErrorView
                  title="Unable to load simulation runs"
                  error={resultsQuery.error}
                  onRetry={() => void resultsQuery.refetch()}
                />
              ) : !latestRun ? (
                <p className="text-xs text-slate-400">
                  No runs executed yet for this scenario. Click Execute to run deterministically.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {latestRun.events.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
                        <p className="font-semibold text-white flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          {ev.stepOrder}. {ev.stageName}
                        </p>
                        <p className="text-slate-400">{ev.detail}</p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <p className="aece-label text-violet-400">Baseline vs. Variation Comparison</p>
                    <div className="space-y-2">
                      {latestRun.results.map((r) => (
                        <div key={r.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-white">{r.variantLabel}</p>
                            <p className="font-mono text-slate-400">
                              Score: {r.compositeScore.toFixed(1)} (Δ {r.outcomeDiff.scoreDeltaVsBaseline >= 0 ? "+" : ""}
                              {r.outcomeDiff.scoreDeltaVsBaseline}) · Spread: {r.conflictSpread} pts · Risk shift: {r.outcomeDiff.riskShift}
                            </p>
                          </div>
                          <VerdictPill status={r.verdict as VerdictKind} label={r.verdict} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Run Detail Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(inspectedRun)}
        onOpenChange={(open) => !open && setInspectedRun(null)}
        title={inspectedRun ? `Simulation Run #${inspectedRun.id}` : "Simulation Run"}
        subtitle={
          inspectedRun
            ? `Engine ${inspectedRun.engineVersion} · ${format(new Date(inspectedRun.completedAt), "yyyy-MM-dd HH:mm:ss")}`
            : undefined
        }
      >
        {inspectedRun && (
          <div className="space-y-4 text-xs">
            {inspectedRun.results.map((variant) => (
              <div key={variant.id} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{variant.variantLabel}</span>
                  <VerdictPill status={variant.verdict as VerdictKind} label={variant.verdict} />
                </div>
                <p className="font-mono text-cyan-300">
                  Composite {variant.compositeScore.toFixed(1)} · Conflict {variant.conflictSpread} pts
                </p>
                <div className="space-y-2">
                  <p className="aece-label text-violet-400">Stakeholder Perspective Outputs</p>
                  {variant.perspectives.map((p) => (
                    <div key={p.role} className="p-2.5 rounded-lg bg-black/30 border border-white/10 space-y-1">
                      <p className="font-semibold text-white">{p.roleLabel}</p>
                      {p.ethicalConcerns.length > 0 && (
                        <p className="text-amber-300">Concerns: {p.ethicalConcerns.join(" · ")}</p>
                      )}
                      {p.recommendations.length > 0 && (
                        <p className="text-slate-300">Rec: {p.recommendations[0]}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
