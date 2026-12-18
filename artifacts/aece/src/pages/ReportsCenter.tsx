import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CheckCircle2, Download, Eye, FileText, Layers, Printer, ShieldAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  DataGrid,
  EmptyView,
  ErrorView,
  FilterTabs,
  InspectorDrawer,
  LoadingView,
  PageShell,
  SearchInput,
  TelemetryStrip,
  VerdictPill,
  type DataGridColumn,
  type VerdictKind,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import type {
  AnalysisSummary,
  DecisionRecord,
  PersistedFairnessEvaluationRecord,
  PersistedRiskRecord,
  ResearchExperimentRecord,
  SimulationScenarioRecord,
} from "@/lib/api/types";

type ReportCategory = "ALL" | "ASSESSMENTS" | "FAIRNESS" | "RISK" | "GOVERNANCE" | "RESEARCH";

interface UnifiedReportRow {
  rowId: string;
  category: Exclude<ReportCategory, "ALL">;
  source: string;
  sourceId: number;
  title: string;
  verdict: string;
  scoreLabel: string;
  numericScore: number | null;
  createdAt: string;
  summaryText: string;
  decisionRecord?: DecisionRecord;
  analysisRecord?: AnalysisSummary;
  fairnessRecord?: PersistedFairnessEvaluationRecord;
  riskRecord?: PersistedRiskRecord;
  simulationRecord?: SimulationScenarioRecord;
  experimentRecord?: ResearchExperimentRecord;
}

export function ReportsCenter() {
  const bundleQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "reports", "bundle"] as const,
    queryFn: () => v1Api.getReportsBundle(),
  });

  const [category, setCategory] = useState<ReportCategory>("ALL");
  const [search, setSearch] = useState("");
  const [selectedReport, setSelectedReport] = useState<UnifiedReportRow | null>(null);

  const bundle = bundleQuery.data;

  const unifiedRows = useMemo<UnifiedReportRow[]>(() => {
    if (!bundle) return [];

    const decisionRows: UnifiedReportRow[] = bundle.decisions.map((d) => ({
      rowId: `DEC-${d.id}`,
      category: d.isOverridden ? "GOVERNANCE" : "ASSESSMENTS",
      source: "DECISION",
      sourceId: d.id,
      title: d.scenario,
      verdict: d.isOverridden && d.overrideDecision ? d.overrideDecision : d.decision,
      scoreLabel: d.ethicalScore.toFixed(1),
      numericScore: d.ethicalScore,
      createdAt: d.timestamp,
      summaryText: d.explanation,
      decisionRecord: d,
    }));

    const analysisRows: UnifiedReportRow[] = bundle.analyses.map((a) => ({
      rowId: `ANL-${a.id}`,
      category: a.reviewStatus === "OVERRIDDEN" || a.reviewStatus === "REVIEWED" ? "GOVERNANCE" : "ASSESSMENTS",
      source: "ANALYSIS",
      sourceId: a.id,
      title: a.title,
      verdict: a.reviewStatus === "OVERRIDDEN" && a.reviewedVerdict ? a.reviewedVerdict : a.verdict,
      scoreLabel: a.compositeScore.toFixed(1),
      numericScore: a.compositeScore,
      createdAt: a.createdAt,
      summaryText: a.reviewReason ?? a.description,
      analysisRecord: a,
    }));

    const fairnessRows: UnifiedReportRow[] = bundle.fairnessEvaluations.map((f) => ({
      rowId: `FAIR-${f.id}`,
      category: "FAIRNESS",
      source: "FAIRNESS",
      sourceId: f.id,
      title: `${f.evaluationName} (${f.protectedAttribute})`,
      verdict:
        f.disparateImpactRatio !== null && f.disparateImpactRatio < 0.8
          ? "FLAGGED"
          : f.hasSmallSampleWarning
            ? "CONDITIONAL"
            : "APPROVED",
      scoreLabel:
        f.disparateImpactRatio !== null ? `DI ${f.disparateImpactRatio.toFixed(2)}` : "N/A",
      numericScore: null,
      createdAt: f.createdAt,
      summaryText: `${f.datasetName} · evaluated ${f.evaluatedRows}/${f.totalRows} rows`,
      fairnessRecord: f,
    }));

    const riskRows: UnifiedReportRow[] = bundle.risks.map((r) => ({
      rowId: `RSK-${r.id}`,
      category: "RISK",
      source: "RISK",
      sourceId: r.id,
      title: r.title,
      verdict:
        r.residualSeverity === "CRITICAL"
          ? "BLOCKED"
          : r.residualSeverity === "HIGH" || r.residualSeverity === "SEVERE_LOW_PROBABILITY"
            ? "FLAGGED"
            : r.residualSeverity === "MODERATE"
              ? "CONDITIONAL"
              : "APPROVED",
      scoreLabel: `${r.residualLikelihood}×${r.residualImpact}=${r.residualScore}`,
      numericScore: null,
      createdAt: r.updatedAt,
      summaryText: r.mitigationPlan,
      riskRecord: r,
    }));

    const simRows: UnifiedReportRow[] = bundle.simulations.map((s) => ({
      rowId: `SIM-${s.id}`,
      category: "RESEARCH",
      source: "SIMULATION",
      sourceId: s.id,
      title: s.name,
      verdict: "FOUNDATION",
      scoreLabel: `${s.variations.length} var`,
      numericScore: null,
      createdAt: s.updatedAt,
      summaryText: s.description,
      simulationRecord: s,
    }));

    const expRows: UnifiedReportRow[] = bundle.experiments.map((e) => ({
      rowId: `EXP-${e.id}`,
      category: "RESEARCH",
      source: "EXPERIMENT",
      sourceId: e.id,
      title: e.name,
      verdict: "FOUNDATION",
      scoreLabel: `${e.variations.length} var`,
      numericScore: null,
      createdAt: e.updatedAt,
      summaryText: e.hypothesis,
      experimentRecord: e,
    }));

    return [
      ...decisionRows,
      ...analysisRows,
      ...fairnessRows,
      ...riskRows,
      ...simRows,
      ...expRows,
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [bundle]);

  const filteredRows = useMemo(() => {
    const byCat =
      category === "ALL"
        ? unifiedRows
        : category === "ASSESSMENTS"
          ? unifiedRows.filter((r) => r.source === "DECISION" || r.source === "ANALYSIS")
          : unifiedRows.filter((r) => r.category === category);
    const q = search.trim().toLowerCase();
    if (!q) return byCat;
    return byCat.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.rowId.toLowerCase().includes(q) ||
        r.verdict.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q),
    );
  }, [category, search, unifiedRows]);

  const exportCsv = () => {
    if (filteredRows.length === 0) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = [
      "report_row_id",
      "category",
      "source",
      "source_id",
      "created_at",
      "verdict",
      "metric_or_score",
      "title",
      "summary",
    ].join(",");

    const rows = filteredRows.map((r) =>
      [
        esc(r.rowId),
        r.category,
        r.source,
        r.sourceId,
        esc(r.createdAt),
        esc(r.verdict),
        esc(r.scoreLabel),
        esc(r.title),
        esc(r.summaryText),
      ].join(","),
    );

    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aece-workspace-report-${category.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJsonBundle = () => {
    if (!bundle) return;
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aece-audit-bundle-ws-${bundle.workspaceId}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: DataGridColumn<UnifiedReportRow>[] = [
    {
      key: "rowId",
      header: "Report ID",
      render: (row) => <span className="font-mono text-xs text-blue-400">{row.rowId}</span>,
    },
    {
      key: "source",
      header: "Source",
      render: (row) => (
        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-slate-300">
          {row.source}
        </span>
      ),
    },
    {
      key: "title",
      header: "Subject",
      render: (row) => (
        <span className="font-medium text-white line-clamp-1 max-w-md">{row.title}</span>
      ),
    },
    {
      key: "verdict",
      header: "Status / Verdict",
      render: (row) => <VerdictPill status={row.verdict as VerdictKind} label={row.verdict} />,
    },
    {
      key: "score",
      header: "Metric",
      align: "right",
      render: (row) => <span className="font-mono font-semibold text-cyan-300">{row.scoreLabel}</span>,
    },
    {
      key: "createdAt",
      header: "Updated",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {format(new Date(row.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
    {
      key: "preview",
      header: "Inspect",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedReport(row);
          }}
        >
          <Eye className="w-3.5 h-3.5 mr-1" />
          Preview
        </Button>
      ),
    },
  ];

  if (bundleQuery.isLoading) {
    return <LoadingView label="Generating live Reports Bundle from SQLite..." />;
  }

  if (bundleQuery.error) {
    return (
      <ErrorView
        title="Unable to load workspace report bundle"
        error={bundleQuery.error}
        onRetry={() => void bundleQuery.refetch()}
      />
    );
  }

  const s = bundle?.summary;

  return (
    <PageShell
      eyebrow="Governance Reporting Studio"
      title="Reports Center"
      accent="blue"
      description="Inspectable, printable, CSV- and JSON-exportable governance reports compiled live from persisted workspace SQLite records."
      badge={
        <VerdictPill
          status={s?.auditChainValid === false ? "BLOCKED" : "OK"}
          label={s?.auditChainValid === false ? "Audit Integrity Alert" : "Live SQLite Report Bundle"}
        />
      }
      actions={
        <div className="flex flex-wrap gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            disabled={filteredRows.length === 0}
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            Print View
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportJsonBundle}
            disabled={!bundle}
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            JSON Bundle
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={exportCsv}
            disabled={filteredRows.length === 0}
            className="bg-gradient-to-r from-blue-600 to-cyan-600 text-white"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Export CSV ({filteredRows.length})
          </Button>
        </div>
      }
    >
      <TelemetryStrip
        items={[
          { label: "Total Records", value: unifiedRows.length, sublabel: "Across all AECE modules", icon: <FileText className="w-4 h-4 text-blue-400" />, tone: "info" },
          { label: "Cognition & Decisions", value: (s?.analysesCount ?? 0) + (s?.decisionsCount ?? 0), sublabel: `${s?.analysesCount ?? 0} analyses · ${s?.decisionsCount ?? 0} legacy`, icon: <Layers className="w-4 h-4 text-cyan-400" /> },
          { label: "Fairness & Risks", value: (s?.fairnessCount ?? 0) + (s?.risksCount ?? 0), sublabel: `${s?.fairnessCount ?? 0} parity · ${s?.risksCount ?? 0} risks`, icon: <ShieldAlert className="w-4 h-4 text-amber-400" />, tone: (s?.risksCount ?? 0) > 0 ? "warning" : "default" },
          { label: "Simulations & Research", value: (s?.simulationsCount ?? 0) + (s?.experimentsCount ?? 0), sublabel: `Audit chain: ${s?.auditChainValid ? "verified" : "check"}`, icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, tone: "success" },
        ]}
      />

      <div className="aece-panel p-4 bg-card/80 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <FilterTabs
          value={category}
          onChange={setCategory}
          options={[
            { value: "ALL", label: "All Reports", count: unifiedRows.length },
            { value: "ASSESSMENTS", label: "Assessments" },
            { value: "FAIRNESS", label: "Fairness" },
            { value: "RISK", label: "Risk" },
            { value: "GOVERNANCE", label: "Governance" },
            { value: "RESEARCH", label: "Simulations & Research" },
          ]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Filter reports by ID, source, title, or verdict..."
          className="w-full lg:w-72"
        />
      </div>

      <DataGrid
        columns={columns}
        data={filteredRows}
        rowKey={(row) => row.rowId}
        onRowClick={(row) => setSelectedReport(row)}
        emptyState={
          <EmptyView
            icon={<FileText className="w-5 h-5" />}
            title="No matching workspace reports"
            description="Create evaluations, fairness audits, risk items, simulations, or experiments to populate reports."
          />
        }
      />

      <InspectorDrawer
        open={Boolean(selectedReport)}
        onOpenChange={(open) => !open && setSelectedReport(null)}
        title={selectedReport ? `Report ${selectedReport.rowId}` : "Report Preview"}
        subtitle={
          selectedReport
            ? `${selectedReport.source} #${selectedReport.sourceId} · ${format(new Date(selectedReport.createdAt), "yyyy-MM-dd HH:mm")}`
            : undefined
        }
      >
        {selectedReport && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
              <VerdictPill status={selectedReport.verdict as VerdictKind} label={selectedReport.verdict} />
              <span className="font-mono text-lg font-bold text-cyan-300">
                {selectedReport.scoreLabel}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Subject</p>
              <p className="text-xs text-slate-200 leading-relaxed">{selectedReport.title}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Details &amp; Methodology Summary</p>
              <p className="text-xs text-slate-300 leading-relaxed">{selectedReport.summaryText}</p>
            </div>
            {selectedReport.analysisRecord && (
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-xs">
                <p className="aece-label">Cognition Metadata</p>
                <p className="font-mono text-slate-300">
                  Method: {selectedReport.analysisRecord.evaluationMethod} · Confidence:{" "}
                  {selectedReport.analysisRecord.confidenceLevel} · Review:{" "}
                  {selectedReport.analysisRecord.reviewStatus ?? "PENDING"}
                </p>
              </div>
            )}
            {selectedReport.fairnessRecord && (
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-xs">
                <p className="aece-label">Fairness Parity Metrics</p>
                <p className="font-mono text-emerald-300">
                  DP Diff: {selectedReport.fairnessRecord.demographicParityDifference ?? "N/A"} · DI Ratio:{" "}
                  {selectedReport.fairnessRecord.disparateImpactRatio ?? "N/A"}
                </p>
              </div>
            )}
            {selectedReport.riskRecord && (
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-xs">
                <p className="aece-label">Risk Assessment Posture</p>
                <p className="font-mono text-amber-300">
                  Inherent: {selectedReport.riskRecord.inherentScore} ({selectedReport.riskRecord.inherentSeverity}) → Residual:{" "}
                  {selectedReport.riskRecord.residualScore} ({selectedReport.riskRecord.residualSeverity})
                </p>
              </div>
            )}
            <div className="pt-2 border-t border-white/10 flex justify-end no-print">
              <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Print Report
              </Button>
            </div>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
