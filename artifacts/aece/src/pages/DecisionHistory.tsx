import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight, ExternalLink, History } from "lucide-react";
import { Link } from "wouter";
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
import { useV1Decisions } from "@/lib/api/hooks";
import type { DecisionRecord, DecisionVerdict } from "@/lib/api/types";

type VerdictFilter = "ALL" | DecisionVerdict;
const PAGE_SIZE = 50;

export function DecisionHistory() {
  const [offset, setOffset] = useState(0);
  const decisionsQuery = useV1Decisions({ limit: PAGE_SIZE, offset });
  const [filter, setFilter] = useState<VerdictFilter>("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DecisionRecord | null>(null);

  const decisions = decisionsQuery.data?.decisions ?? [];
  const total = decisionsQuery.data?.total ?? decisions.length;

  const filtered = useMemo(() => {
    return decisions.filter((d) => {
      const effective = d.isOverridden && d.overrideDecision ? d.overrideDecision : d.decision;
      if (filter !== "ALL" && effective !== filter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return d.scenario.toLowerCase().includes(q) || `dec-${d.id}`.includes(q);
    });
  }, [decisions, filter, search]);

  const columns: DataGridColumn<DecisionRecord>[] = [
    {
      key: "id",
      header: "ID",
      render: (row) => <span className="font-mono text-xs text-blue-400">DEC-{row.id}</span>,
    },
    {
      key: "scenario",
      header: "Scenario",
      render: (row) => (
        <span className="font-medium text-white line-clamp-1 max-w-lg">{row.scenario}</span>
      ),
    },
    {
      key: "verdict",
      header: "Verdict",
      render: (row) => {
        const eff = row.isOverridden && row.overrideDecision ? row.overrideDecision : row.decision;
        return (
          <VerdictPill
            status={eff as VerdictKind}
            label={row.isOverridden ? `${eff} (Override)` : eff}
          />
        );
      },
    },
    {
      key: "score",
      header: "Ethical Score",
      align: "right",
      render: (row) => (
        <span className="font-mono font-semibold text-cyan-300">{row.ethicalScore.toFixed(1)}</span>
      ),
    },
    {
      key: "timestamp",
      header: "Evaluated",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {format(new Date(row.timestamp), "MMM d, yyyy")}
        </span>
      ),
    },
  ];

  if (decisionsQuery.isLoading) {
    return <LoadingView label="Loading Decision History..." />;
  }

  if (decisionsQuery.error) {
    return (
      <ErrorView
        title="Unable to load decision history"
        error={decisionsQuery.error}
        onRetry={() => void decisionsQuery.refetch()}
      />
    );
  }

  const avgScore =
    decisions.length > 0
      ? (decisions.reduce((acc, d) => acc + d.ethicalScore, 0) / decisions.length).toFixed(1)
      : "—";

  return (
    <PageShell
      eyebrow="Governance Ledger · Historical Archive"
      title="Decision History"
      accent="blue"
      description="Searchable archive of ethical evaluations, framework scores, human overrides, and explainability links."
    >
      <TelemetryStrip
        items={[
          { label: "Total Decisions", value: total, sublabel: `Showing ${decisions.length} on page`, icon: <History className="w-4 h-4 text-blue-400" />, tone: "info" },
          { label: "Mean Score", value: avgScore, sublabel: "Across current page", tone: "success" },
          { label: "Overridden", value: decisions.filter((d) => d.isOverridden).length, sublabel: "Human governance interventions", tone: "warning" },
          { label: "Filtered View", value: filtered.length, sublabel: "Matching active criteria" },
        ]}
      />

      <div className="aece-panel p-4 bg-card/80 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <FilterTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: "ALL", label: "All", count: decisions.length },
            { value: "APPROVED", label: "Approved" },
            { value: "CONDITIONAL", label: "Conditional" },
            { value: "FLAGGED", label: "Flagged" },
            { value: "BLOCKED", label: "Blocked" },
          ]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search scenario or DEC-ID..."
          className="w-full lg:w-72"
        />
      </div>

      <DataGrid
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        onRowClick={(row) => setSelected(row)}
        emptyState={
          <EmptyView
            icon={<History className="w-5 h-5" />}
            title="No matching decisions"
            description="Adjust your filters or evaluate a new scenario in Cognition Lab."
          />
        }
      />

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing {offset + 1}–{Math.min(offset + decisions.length, total)} of {total}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
            >
              Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}

      <InspectorDrawer
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
        title={selected ? `Decision DEC-${selected.id}` : "Decision Detail"}
        subtitle={selected ? format(new Date(selected.timestamp), "yyyy-MM-dd HH:mm") : undefined}
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
              <VerdictPill
                status={(selected.isOverridden && selected.overrideDecision ? selected.overrideDecision : selected.decision) as VerdictKind}
                label={selected.isOverridden && selected.overrideDecision ? `${selected.overrideDecision} (Override)` : selected.decision}
              />
              <span className="font-mono text-lg font-bold text-cyan-300">
                {selected.ethicalScore.toFixed(1)} / 100
              </span>
            </div>
            {selected.isOverridden && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1 text-xs">
                <p className="aece-label text-amber-300">Human Override Justification</p>
                <p className="text-slate-200">
                  Original verdict: {selected.decision} → Override: {selected.overrideDecision}
                </p>
                <p className="text-slate-300">
                  {selected.overrideReason ?? "No override justification text recorded."}
                </p>
              </div>
            )}
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Scenario</p>
              <p className="text-xs text-slate-200 leading-relaxed">{selected.scenario}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Reasoning Summary</p>
              <p className="text-xs text-slate-400 leading-relaxed">{selected.explanation}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
              {Object.entries(selected.frameworkScores).map(([k, v]) => (
                <div key={k} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                  <p className="text-[10px] uppercase text-slate-400 truncate">{k}</p>
                  <p className="font-mono text-xs font-bold text-white mt-0.5">
                    {Number(v).toFixed(0)}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-white/10 flex flex-wrap justify-between gap-2">
              <Link href={`/explainability?decisionId=${selected.id}`}>
                <Button type="button" variant="outline" size="sm">
                  Explainability Lab <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
              <Link href={`/audit?resourceType=decision&resourceId=${selected.id}`}>
                <Button type="button" variant="outline" size="sm">
                  Audit Trail <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
