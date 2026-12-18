import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  AlertTriangle,
  Database,
  FileSpreadsheet,
  GitCompare,
  Save,
  Scale,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
  InspectorDrawer,
  PageShell,
  SectionTitle,
  TelemetryStrip,
  VerdictPill,
  type DataGridColumn,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import type { PersistedFairnessEvaluationRecord } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  computeGroupFairness,
  parseCsvDataset,
  type ParsedCsvDataset,
} from "@/lib/fairness";

const FAIRNESS_METHODOLOGY_VERSION = "aece-fairness-v1.0";

export function FairnessLab() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canSave =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";

  const datasetsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "datasets"] as const,
    queryFn: () => v1Api.listDatasets(),
  });

  const evaluationsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "fairness", "evaluations"] as const,
    queryFn: () => v1Api.listFairnessEvaluations(),
  });

  const saveDatasetMutation = useMutation({
    mutationFn: (body: Parameters<typeof v1Api.createDataset>[0]) => v1Api.createDataset(body),
  });

  const saveEvaluationMutation = useMutation({
    mutationFn: (body: Parameters<typeof v1Api.createFairnessEvaluation>[0]) =>
      v1Api.createFairnessEvaluation(body),
  });

  const [csvData, setCsvData] = useState<ParsedCsvDataset | null>(null);
  const [evaluationName, setEvaluationName] = useState("");
  const [groupCol, setGroupCol] = useState("");
  const [secondaryCol, setSecondaryCol] = useState("");
  const [outcomeCol, setOutcomeCol] = useState("");
  const [positiveValue, setPositiveValue] = useState("1");
  const [referenceGroup, setReferenceGroup] = useState("");
  const [lawfulBasisConfirmed, setLawfulBasisConfirmed] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  const [inspectedEval, setInspectedEval] = useState<PersistedFairnessEvaluationRecord | null>(null);
  const [compareIds, setCompareIds] = useState<[number | "", number | ""]>(["", ""]);

  const datasets = datasetsQuery.data?.datasets ?? [];
  const evaluations = evaluationsQuery.data?.evaluations ?? [];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);
    setReferenceGroup("");
    try {
      const text = await file.text();
      const parsed = parseCsvDataset(text, file.name);
      if (parsed.headers.length < 2) {
        setCsvError("Dataset must contain at least 2 distinct columns (group and outcome).");
        return;
      }
      setCsvData(parsed);
      setEvaluationName(`${file.name.replace(/\.csv$/i, "")} Parity Check`);
      setGroupCol(parsed.headers[0] ?? "");
      setOutcomeCol(parsed.headers[parsed.headers.length - 1] ?? "");
      setSecondaryCol("");
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : "Failed to parse CSV.");
    }
  };

  const availableGroups = useMemo(() => {
    if (!csvData || !groupCol) return [];
    const set = new Set<string>();
    for (const r of csvData.rows) {
      const val = (r[groupCol] ?? "").trim();
      if (val) set.add(val);
    }
    return Array.from(set);
  }, [csvData, groupCol]);

  const columnsConflict = Boolean(groupCol && outcomeCol && groupCol === outcomeCol);

  const fairnessResult = useMemo(() => {
    if (
      !csvData ||
      !groupCol ||
      !outcomeCol ||
      columnsConflict ||
      !lawfulBasisConfirmed ||
      !positiveValue.trim()
    ) {
      return null;
    }
    return computeGroupFairness({
      rows: csvData.rows,
      groupColumn: groupCol,
      outcomeColumn: outcomeCol,
      positiveOutcomeValue: positiveValue,
      referenceGroup: referenceGroup || undefined,
      secondaryColumn: secondaryCol || undefined,
    });
  }, [
    csvData,
    groupCol,
    outcomeCol,
    columnsConflict,
    positiveValue,
    referenceGroup,
    secondaryCol,
    lawfulBasisConfirmed,
  ]);

  const handleSaveDatasetAndEval = async (mode: "dataset" | "evaluation") => {
    if (!csvData) return;
    if (mode === "dataset") {
      try {
        await saveDatasetMutation.mutateAsync({
          name: csvData.fileName,
          description: `Fairness schema (${csvData.rows.length} rows, ${csvData.headers.length} columns)`,
          rowCount: csvData.rows.length,
          columnCount: csvData.headers.length,
          schema: csvData.profiles,
        });
        await queryClient.invalidateQueries({ queryKey: [...v1QueryKeys.all, "datasets"] });
        toast({ title: "Dataset schema persisted (raw CSV stays local)" });
      } catch (err) {
        toast({
          variant: "destructive",
          title: "Failed to save dataset schema",
          description: err instanceof Error ? err.message : "Server error.",
        });
      }
      return;
    }

    if (!fairnessResult || !evaluationName.trim()) {
      toast({
        variant: "destructive",
        title: "Missing evaluation name or metrics",
        description: "Compute fairness metrics and provide an evaluation name first.",
      });
      return;
    }

    try {
      const matchedDataset = datasets.find((d) => d.name === csvData.fileName);
      await saveEvaluationMutation.mutateAsync({
        datasetId: matchedDataset?.id,
        datasetName: csvData.fileName,
        evaluationName: evaluationName.trim(),
        protectedAttribute: fairnessResult.groupColumn,
        positiveOutcomeLabel: fairnessResult.positiveOutcomeValue,
        referenceGroup: fairnessResult.referenceGroup,
        comparisonConvention:
          "DP Diff = max(rate) − min(rate); DI Ratio = min(rate) / max(rate) with 0.80 four-fifths heuristic",
        totalRows: fairnessResult.totalRows,
        evaluatedRows: fairnessResult.evaluatedRows,
        excludedMissingGroupRows: fairnessResult.excludedMissingGroupRows,
        excludedMissingOutcomeRows: fairnessResult.excludedMissingOutcomeRows,
        excludedInvalidOutcomeRows: fairnessResult.excludedInvalidOutcomeRows,
        groupResults: fairnessResult.groups,
        intersectional: fairnessResult.intersectional ?? null,
        demographicParityDifference: fairnessResult.demographicParityDifference,
        disparateImpactRatio: fairnessResult.disparateImpactRatio,
        hasSmallSampleWarning: fairnessResult.hasSmallSampleWarning,
        methodologyVersion: FAIRNESS_METHODOLOGY_VERSION,
        scopeLimitations: fairnessResult.limitations,
      });
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      toast({
        title: "Fairness evaluation saved to SQLite",
        description: "Derived group statistics persisted & logged to Audit Trail (zero raw CSV uploaded).",
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to save fairness evaluation",
        description: err instanceof Error ? err.message : "Validation or RBAC error.",
      });
    }
  };

  const evalColumns: DataGridColumn<PersistedFairnessEvaluationRecord>[] = [
    {
      key: "name",
      header: "Evaluation",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.evaluationName}</p>
          <p className="text-xs font-mono text-slate-400">
            {row.datasetName} · attr: {row.protectedAttribute} (n={row.evaluatedRows})
          </p>
        </div>
      ),
    },
    {
      key: "dp",
      header: "DP Diff",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-emerald-300">
          {row.demographicParityDifference !== null ? row.demographicParityDifference.toFixed(3) : "N/A"}
        </span>
      ),
    },
    {
      key: "di",
      header: "DI Ratio",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-cyan-300">
          {row.disparateImpactRatio !== null ? row.disparateImpactRatio.toFixed(3) : "N/A"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Saved",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {format(new Date(row.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
  ];

  const compareA = evaluations.find((e) => e.id === compareIds[0]);
  const compareB = evaluations.find((e) => e.id === compareIds[1]);

  return (
    <PageShell
      eyebrow="Division 03 · Privacy-Preserving Group Fairness & Persisted History"
      title="Fairness Lab"
      accent="emerald"
      description="Raw CSV rows stay in your browser; only validated, non-PII derived group metrics and methodology metadata persist to SQLite."
      badge={<VerdictPill status="FOUNDATION" label="Derived Evaluation History Active" />}
    >
      <TelemetryStrip
        items={[
          {
            label: "Saved Evaluations",
            value: evaluations.length,
            sublabel: "Persisted via /api/v1/fairness/evaluations",
            icon: <Database className="w-4 h-4 text-emerald-400" />,
            tone: "info",
          },
          {
            label: "Evaluated / Total Rows",
            value: fairnessResult
              ? `${fairnessResult.evaluatedRows} / ${fairnessResult.totalRows}`
              : csvData
                ? `${csvData.rows.length} loaded`
                : "—",
            sublabel: csvData ? csvData.fileName : "Upload CSV locally",
            icon: <FileSpreadsheet className="w-4 h-4 text-cyan-400" />,
          },
          {
            label: "DP Difference (max−min)",
            value:
              fairnessResult && fairnessResult.demographicParityDifference !== null
                ? fairnessResult.demographicParityDifference.toFixed(3)
                : "—",
            sublabel: "0.000 = exact parity across groups",
            icon: <Scale className="w-4 h-4 text-emerald-400" />,
            tone:
              fairnessResult &&
              fairnessResult.demographicParityDifference !== null &&
              fairnessResult.demographicParityDifference > 0.1
                ? "warning"
                : "success",
          },
          {
            label: "Disparate Impact (min/max)",
            value:
              fairnessResult && fairnessResult.disparateImpactRatio !== null
                ? fairnessResult.disparateImpactRatio.toFixed(3)
                : "—",
            sublabel: "0.800 heuristic (not proof of legality)",
            icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
            tone:
              fairnessResult &&
              fairnessResult.disparateImpactRatio !== null &&
              fairnessResult.disparateImpactRatio < 0.8
                ? "danger"
                : "default",
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 space-y-6">
          <div className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
            <SectionTitle
              title="Local CSV Profiler & Attribute Setup"
              description="Raw records never leave your browser; only aggregated statistics persist when you click Save Evaluation."
            />

            <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-emerald-500/35 bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08] cursor-pointer transition-colors text-center">
              <Upload className="w-5 h-5 text-emerald-400" />
              <span className="text-xs font-medium text-white">
                {csvData ? `Loaded: ${csvData.fileName}` : "Upload CSV Evaluation Dataset"}
              </span>
              <input type="file" accept=".csv,text/csv" onChange={(e) => void handleFileChange(e)} className="hidden" />
            </label>

            {csvError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300">
                {csvError}
              </div>
            )}

            {csvData && (
              <div className="space-y-3 pt-1">
                <Field label="Evaluation Name" htmlFor="fair-eval-name" required>
                  <input
                    id="fair-eval-name"
                    type="text"
                    required
                    value={evaluationName}
                    onChange={(e) => setEvaluationName(e.target.value)}
                    placeholder="e.g., Q4 Credit Approval Parity Audit"
                    className="aece-input"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Protected Attribute" htmlFor="fair-group">
                    <select
                      id="fair-group"
                      value={groupCol}
                      onChange={(e) => {
                        const next = e.target.value;
                        setGroupCol(next);
                        setReferenceGroup("");
                        if (next === secondaryCol) setSecondaryCol("");
                      }}
                      className="aece-input"
                    >
                      {csvData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Outcome Column" htmlFor="fair-out">
                    <select
                      id="fair-out"
                      value={outcomeCol}
                      onChange={(e) => {
                        const next = e.target.value;
                        setOutcomeCol(next);
                        if (next === secondaryCol) setSecondaryCol("");
                      }}
                      className="aece-input"
                    >
                      {csvData.headers.map((h) => (
                        <option key={h} value={h} disabled={h === groupCol}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {columnsConflict && (
                  <p className="text-xs text-red-400">
                    Protected attribute and outcome column must be distinct columns.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Favorable Outcome Value" htmlFor="fair-pos">
                    <input
                      id="fair-pos"
                      type="text"
                      value={positiveValue}
                      onChange={(e) => setPositiveValue(e.target.value)}
                      className="aece-input"
                    />
                  </Field>
                  <Field label="Reference Group" htmlFor="fair-ref">
                    <select
                      id="fair-ref"
                      value={referenceGroup}
                      onChange={(e) => setReferenceGroup(e.target.value)}
                      className="aece-input"
                    >
                      <option value="">Auto (highest rate)</option>
                      {availableGroups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label="Optional Intersectional Attribute" htmlFor="fair-sec">
                  <select
                    id="fair-sec"
                    value={secondaryCol}
                    onChange={(e) => setSecondaryCol(e.target.value)}
                    className="aece-input"
                  >
                    <option value="">None (single-attribute parity)</option>
                    {csvData.headers
                      .filter((h) => h !== groupCol && h !== outcomeCol)
                      .map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                  </select>
                </Field>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lawfulBasisConfirmed}
                    onChange={(e) => setLawfulBasisConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-slate-300 leading-relaxed">
                    I confirm lawful governance basis and positive outcome (<code>{positiveValue || "unset"}</code>) for evaluating <code>{groupCol}</code>.
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canSave || saveDatasetMutation.isPending}
                    onClick={() => void handleSaveDatasetAndEval("dataset")}
                  >
                    {saveDatasetMutation.isPending ? "Saving..." : "Save Schema"}
                  </Button>
                  <Button
                    type="button"
                    disabled={!canSave || !fairnessResult || saveEvaluationMutation.isPending}
                    onClick={() => void handleSaveDatasetAndEval("evaluation")}
                    className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white"
                  >
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                    {saveEvaluationMutation.isPending ? "Saving..." : "Save Evaluation"}
                  </Button>
                </div>
                {!canSave && (
                  <p className="text-xs text-amber-300">
                    Role "{activeWs?.role}" cannot save datasets or evaluations.
                  </p>
                )}
                {datasets.length > 0 && (
                  <p className="text-[11px] font-mono text-slate-400">
                    {datasets.length} dataset schema(s) registered in workspace.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-7 space-y-6">
          <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
            <SectionTitle
              title="Group Selection Rates & Parity Calculation"
              description="Selection Rate = Positive Outcomes / Eligible Group Members."
            />
            {!csvData ? (
              <EmptyView
                icon={<Scale className="w-5 h-5" />}
                title="No dataset loaded"
                description="Upload a CSV file on the left or inspect a persisted evaluation below."
              />
            ) : !lawfulBasisConfirmed ? (
              <EmptyView
                icon={<ShieldCheck className="w-5 h-5" />}
                title="Lawful-Basis Confirmation Required"
                description="Confirm lawful governance basis to compute disparity metrics."
              />
            ) : fairnessResult ? (
              <div className="space-y-4">
                {fairnessResult.hasSmallSampleWarning && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-center gap-2 text-xs text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Small-sample warning: one or more groups have &lt; 30 eligible rows.
                    </span>
                  </div>
                )}
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={fairnessResult.groups.map((g) => ({
                        group: g.group,
                        ratePct: g.selectionRatePct ?? 0,
                      }))}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis dataKey="group" tick={{ fill: "#94A3B8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: "#94A3B8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0B1120",
                          border: "1px solid rgba(255,255,255,0.15)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="ratePct" name="Selection Rate (%)" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {fairnessResult.intersectional && (
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="aece-label text-cyan-300">
                        Intersectional Breakdown ({groupCol} × {fairnessResult.intersectional.secondaryColumn})
                      </p>
                      <span className="font-mono text-[11px] text-amber-300">
                        {fairnessResult.intersectional.sufficientData
                          ? `Min cell n=${fairnessResult.intersectional.minCellCount}`
                          : `Low power (min cell n=${fairnessResult.intersectional.minCellCount} < 10)`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {fairnessResult.intersectional.cells.map((cell) => (
                        <div key={cell.label} className="p-2 rounded bg-white/[0.02] border border-white/10">
                          <p className="font-medium text-white truncate">{cell.label}</p>
                          <p className="font-mono text-emerald-300">
                            {cell.ratePct !== null ? `${cell.ratePct}%` : "N/A"} ({cell.positiveCount}/{cell.eligibleCount})
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-xs">
                  <p className="aece-label text-slate-300">Formula &amp; Scope Limitations ({FAIRNESS_METHODOLOGY_VERSION})</p>
                  {fairnessResult.limitations.map((lim) => (
                    <p key={lim} className="text-slate-400">
                      • {lim}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Persisted Fairness Evaluation History */}
          <section className="space-y-3">
            <SectionTitle
              title="Persisted Fairness Evaluation History"
              description="Click any saved evaluation to inspect group counts, methodology version, and limitations."
            />
            {evaluationsQuery.error ? (
              <ErrorView
                title="Unable to load fairness evaluations"
                error={evaluationsQuery.error}
                onRetry={() => void evaluationsQuery.refetch()}
              />
            ) : (
            <DataGrid
              columns={evalColumns}
              data={evaluations}
              rowKey={(row) => row.id}
              onRowClick={(row) => setInspectedEval(row)}
              isLoading={evaluationsQuery.isLoading}
              emptyState={
                <EmptyView
                  icon={<Database className="w-5 h-5" />}
                  title="No saved fairness evaluations yet"
                  description="Compute a CSV fairness profile and click Save Evaluation to persist derived metrics."
                />
              }
            />
            )}
          </section>

          {/* Compare Two Saved Evaluations */}
          {evaluations.length >= 2 && (
            <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
              <SectionTitle
                title="Compare Saved Evaluations"
                description="Side-by-side comparison of Demographic Parity Difference and Disparate Impact Ratio."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  aria-label="Select first evaluation"
                  value={compareIds[0]}
                  onChange={(e) =>
                    setCompareIds([e.target.value ? Number(e.target.value) : "", compareIds[1]])
                  }
                  className="aece-input"
                >
                  <option value="">Select Evaluation A...</option>
                  {evaluations.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      #{ev.id} · {ev.evaluationName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select second evaluation"
                  value={compareIds[1]}
                  onChange={(e) =>
                    setCompareIds([compareIds[0], e.target.value ? Number(e.target.value) : ""])
                  }
                  className="aece-input"
                >
                  <option value="">Select Evaluation B...</option>
                  {evaluations.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      #{ev.id} · {ev.evaluationName}
                    </option>
                  ))}
                </select>
              </div>
              {compareA && compareB && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {[compareA, compareB].map((ev) => (
                    <div key={ev.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                      <p className="font-semibold text-white flex items-center gap-1.5">
                        <GitCompare className="w-3.5 h-3.5 text-emerald-400" />
                        {ev.evaluationName}
                      </p>
                      <p className="font-mono text-slate-400">
                        n={ev.evaluatedRows} · attr={ev.protectedAttribute}
                      </p>
                      <p className="font-mono text-emerald-300">
                        DP Diff:{" "}
                        {ev.demographicParityDifference !== null
                          ? ev.demographicParityDifference.toFixed(3)
                          : "N/A"}
                      </p>
                      <p className="font-mono text-cyan-300">
                        DI Ratio:{" "}
                        {ev.disparateImpactRatio !== null ? ev.disparateImpactRatio.toFixed(3) : "N/A"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Saved Evaluation Detail Drawer */}
      <InspectorDrawer
        open={Boolean(inspectedEval)}
        onOpenChange={(open) => !open && setInspectedEval(null)}
        title={inspectedEval?.evaluationName ?? "Fairness Evaluation"}
        subtitle={
          inspectedEval
            ? `FAIR-${inspectedEval.id} · ${inspectedEval.methodologyVersion} · Evaluator: ${inspectedEval.evaluatorName}`
            : undefined
        }
      >
        {inspectedEval && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">DP Difference</p>
                <p className="font-mono text-lg font-bold text-emerald-300 mt-1">
                  {inspectedEval.demographicParityDifference !== null
                    ? inspectedEval.demographicParityDifference.toFixed(3)
                    : "N/A"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Disparate Impact Ratio</p>
                <p className="font-mono text-lg font-bold text-cyan-300 mt-1">
                  {inspectedEval.disparateImpactRatio !== null
                    ? inspectedEval.disparateImpactRatio.toFixed(3)
                    : "N/A"}
                </p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Convention &amp; Coverage</p>
              <p className="text-slate-200">{inspectedEval.comparisonConvention}</p>
              <p className="font-mono text-slate-400">
                Evaluated {inspectedEval.evaluatedRows} / {inspectedEval.totalRows} rows (Excluded
                missing group: {inspectedEval.excludedMissingGroupRows}, missing outcome:{" "}
                {inspectedEval.excludedMissingOutcomeRows}
                {inspectedEval.excludedInvalidOutcomeRows
                  ? `, invalid outcome: ${inspectedEval.excludedInvalidOutcomeRows}`
                  : ""}
                )
              </p>
            </div>
            <div className="rounded-xl border border-white/10 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] font-mono text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Group</th>
                    <th className="px-3 py-2 text-right">Pos / Eligible</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 font-mono">
                  {inspectedEval.groupResults.map((g) => (
                    <tr key={g.group}>
                      <td className="px-3 py-2 font-sans text-white">{g.group}</td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {g.positiveCount} / {g.eligibleCount}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-300">
                        {g.selectionRatePct !== null ? `${g.selectionRatePct}%` : "N/A"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Scope Limitations</p>
              {inspectedEval.scopeLimitations.map((l) => (
                <p key={l} className="text-slate-400">
                  • {l}
                </p>
              ))}
            </div>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
