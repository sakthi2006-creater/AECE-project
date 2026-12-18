import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Plus, ShieldAlert, Trash2 } from "lucide-react";
import {
  ConfirmModal,
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
  InspectorDrawer,
  LoadingView,
  PageShell,
  SearchInput,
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
import type { PersistedRiskRecord } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  classifyRiskSeverity,
  IMPACT_ANCHORS,
  LIKELIHOOD_ANCHORS,
  RISK_METHODOLOGY_NOTE,
  type MitigationStatus,
  type NistRmfFunction,
  type RiskSeverityBand,
} from "@/lib/risk";

const RISK_CATEGORIES = [
  "Validity and Reliability",
  "Safety",
  "Security and Resilience",
  "Privacy",
  "Fairness and Harmful Bias",
  "Explainability and Transparency",
  "Accountability",
  "Human Oversight",
  "Operational and Societal Impacts",
];

function severityToVerdict(band: RiskSeverityBand): VerdictKind {
  switch (band) {
    case "LOW":
      return "APPROVED";
    case "MODERATE":
      return "CONDITIONAL";
    case "HIGH":
    case "SEVERE_LOW_PROBABILITY":
      return "FLAGGED";
    case "CRITICAL":
      return "BLOCKED";
  }
}

export function RiskIntelligence() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canCreate =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";
  const canEdit = canCreate;
  const canDelete =
    activeWs?.role === "owner" || activeWs?.role === "administrator";

  const risksQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "risks"] as const,
    queryFn: () => v1Api.listRisks(),
  });
  const systemsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems"] as const,
    queryFn: () => v1Api.listAiSystems(),
  });

  const createMutation = useMutation({
    mutationFn: (body: Parameters<typeof v1Api.createRisk>[0]) => v1Api.createRisk(body),
  });

  const updateMutation = useMutation({
    mutationFn: (params: { id: number; body: Parameters<typeof v1Api.updateRisk>[1] }) =>
      v1Api.updateRisk(params.id, params.body),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => v1Api.deleteRisk(id),
  });

  const [selectedCell, setSelectedCell] = useState<{ l: number; i: number } | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | MitigationStatus>("ALL");
  const [search, setSearch] = useState("");
  const [drawerRisk, setDrawerRisk] = useState<PersistedRiskRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Create form state
  const [title, setTitle] = useState("");
  const [linkedSystemId, setLinkedSystemId] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(RISK_CATEGORIES[0]);
  const [nistFunction, setNistFunction] = useState<NistRmfFunction>("MAP");
  const [owner, setOwner] = useState("AI Governance Lead");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [inherentLikelihood, setInherentLikelihood] = useState(3);
  const [inherentImpact, setInherentImpact] = useState(4);
  const [residualLikelihood, setResidualLikelihood] = useState(2);
  const [residualImpact, setResidualImpact] = useState(3);
  const [mitigation, setMitigation] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Edit drawer state
  const [editOwner, setEditOwner] = useState("");
  const [editMitigation, setEditMitigation] = useState("");
  const [editResL, setEditResL] = useState(2);
  const [editResI, setEditResI] = useState(2);

  const openInspector = (row: PersistedRiskRecord) => {
    setDrawerRisk(row);
    setEditOwner(row.ownerName);
    setEditMitigation(row.mitigationPlan);
    setEditResL(row.residualLikelihood);
    setEditResI(row.residualImpact);
  };

  const handleAddRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !mitigation.trim()) {
      setFormError("Risk title and mitigation plan are required.");
      return;
    }
    setFormError(null);
    try {
      await createMutation.mutateAsync({
        aiSystemId: linkedSystemId ? Number(linkedSystemId) : undefined,
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        nistFunction,
        likelihood: inherentLikelihood,
        impact: inherentImpact,
        residualLikelihood,
        residualImpact,
        ownerName: owner.trim() || "Unassigned",
        evidenceRefs: evidenceRef.trim() ? [evidenceRef.trim()] : [],
        mitigationPlan: mitigation.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      toast({ title: "Risk persisted to SQLite and logged to Audit Trail" });
      setTitle("");
      setDescription("");
      setEvidenceRef("");
      setMitigation("");
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save risk.");
    }
  };

  const handleStatusChange = async (id: number, nextStatus: MitigationStatus) => {
    try {
      const updated = await updateMutation.mutateAsync({ id, body: { status: nextStatus } });
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setDrawerRisk(updated);
      toast({ title: `Risk status persisted (${nextStatus}) & audited` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to update status",
        description: err instanceof Error ? err.message : "Permission or validation error.",
      });
    }
  };

  const handleSaveEdits = async () => {
    if (!drawerRisk) return;
    if (editOwner.trim().length < 2 || editMitigation.trim().length < 3) {
      toast({
        variant: "destructive",
        title: "Validation required",
        description: "Owner (min 2 chars) and mitigation plan (min 3 chars) cannot be cleared.",
      });
      return;
    }
    try {
      const updated = await updateMutation.mutateAsync({
        id: drawerRisk.id,
        body: {
          ownerName: editOwner.trim(),
          mitigationPlan: editMitigation.trim(),
          residualLikelihood: editResL,
          residualImpact: editResI,
        },
      });
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      setDrawerRisk(updated);
      toast({ title: "Risk details updated & audited" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: err instanceof Error ? err.message : "Unable to persist risk update.",
      });
    }
  };

  const handleDeleteRisk = async () => {
    if (!drawerRisk) return;
    try {
      await deleteMutation.mutateAsync(drawerRisk.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      toast({ title: `Risk RSK-${drawerRisk.id} deleted & audited` });
      setDeleteConfirmOpen(false);
      setDrawerRisk(null);
    } catch (err) {
      setDeleteConfirmOpen(false);
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Insufficient role or server error.",
      });
    }
  };

  const risks = risksQuery.data?.risks ?? [];

  const filtered = useMemo(() => {
    return risks.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (selectedCell && (r.residualLikelihood !== selectedCell.l || r.residualImpact !== selectedCell.i)) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.ownerName.toLowerCase().includes(q)
      );
    });
  }, [risks, statusFilter, selectedCell, search]);

  const highOrCatastrophicCount = risks.filter(
    (r) =>
      r.status !== "MITIGATED" &&
      (r.residualSeverity === "HIGH" ||
        r.residualSeverity === "CRITICAL" ||
        r.residualSeverity === "SEVERE_LOW_PROBABILITY"),
  ).length;

  const severeLowProbCount = risks.filter(
    (r) => r.residualSeverity === "SEVERE_LOW_PROBABILITY",
  ).length;

  const columns: DataGridColumn<PersistedRiskRecord>[] = [
    {
      key: "id",
      header: "ID",
      render: (row) => <span className="font-mono text-xs text-amber-400">RSK-{row.id}</span>,
    },
    {
      key: "title",
      header: "Risk & NIST RMF Domain",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.title}</p>
          <p className="text-xs text-slate-400">
            {row.category} · <span className="font-mono text-amber-300">{row.nistFunction}</span>
          </p>
        </div>
      ),
    },
    {
      key: "inherent",
      header: "Inherent",
      align: "center",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {row.likelihood}×{row.impact} ({row.inherentScore})
        </span>
      ),
    },
    {
      key: "residual",
      header: "Residual",
      align: "center",
      render: (row) => (
        <div className="flex flex-col items-center gap-1">
          <VerdictPill status={severityToVerdict(row.residualSeverity)} label={row.residualSeverity} />
          <span className="font-mono text-[10px] text-slate-400">
            {row.residualLikelihood}×{row.residualImpact} ({row.residualScore})
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <span className="font-mono text-xs text-slate-200">{row.status}</span>,
    },
  ];

  if (risksQuery.isLoading) {
    return <LoadingView label="Loading persisted workspace risk register..." />;
  }

  if (risksQuery.error) {
    return (
      <ErrorView
        title="Unable to load persisted risk register"
        error={risksQuery.error}
        onRetry={() => void risksQuery.refetch()}
      />
    );
  }

  return (
    <PageShell
      eyebrow="Division 04 · SQLite-Persisted Risk Register & NIST AI RMF"
      title="Risk Intelligence"
      accent="amber"
      description="Workspace-scoped persistent risk register with 5×5 residual matrix, anchored scales, inherent vs. residual tracking, and audit-logged mitigation workflows."
      badge={<VerdictPill status="FOUNDATION" label="SQLite Persistence Active" />}
      actions={
        canCreate ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="bg-gradient-to-r from-amber-500 to-orange-600 text-white"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Log Risk Item
          </Button>
        ) : (
          <span className="text-xs font-mono text-amber-300">
            Role ({activeWs?.role}) is read-only
          </span>
        )
      }
    >
      <TelemetryStrip
        items={[
          { label: "Persisted Risks", value: risks.length, sublabel: "Stored in /api/v1/risks", icon: <ShieldAlert className="w-4 h-4 text-amber-400" /> },
          { label: "High / Critical Residual", value: highOrCatastrophicCount, sublabel: "Unmitigated priority risks", tone: highOrCatastrophicCount > 0 ? "danger" : "default" },
          { label: "Catastrophic Low-Prob", value: severeLowProbCount, sublabel: "Impact = 5 elevated regardless of L×I", tone: severeLowProbCount > 0 ? "warning" : "default" },
          { label: "Mitigated", value: risks.filter((r) => r.status === "MITIGATED").length, sublabel: "Verified controls", tone: "success" },
        ]}
      />

      <div className="aece-panel-muted px-4 py-3 flex items-start gap-3 text-xs text-slate-300 border-amber-500/25">
        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p>{RISK_METHODOLOGY_NOTE}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 space-y-4">
          <div className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <SectionTitle title="5×5 Residual Risk Matrix" description="Click any cell to filter register." />
              {selectedCell && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedCell(null)}>
                  Clear ({selectedCell.l}×{selectedCell.i})
                </Button>
              )}
            </div>
            <div className="space-y-1.5">
              {[5, 4, 3, 2, 1].map((l) => (
                <div key={l} className="grid grid-cols-6 gap-1.5 items-center">
                  <span className="text-[11px] font-mono text-slate-400 text-right pr-1">L{l}</span>
                  {[1, 2, 3, 4, 5].map((i) => {
                    const band = classifyRiskSeverity(l, i);
                    const count = risks.filter((r) => r.residualLikelihood === l && r.residualImpact === i).length;
                    const active = selectedCell?.l === l && selectedCell?.i === i;
                    const tone =
                      band === "CRITICAL"
                        ? "bg-red-500/25 border-red-500/45 text-red-200"
                        : band === "SEVERE_LOW_PROBABILITY"
                          ? "bg-orange-500/20 border-orange-400/50 text-orange-200"
                          : band === "HIGH"
                            ? "bg-amber-500/20 border-amber-500/40 text-amber-200"
                            : band === "MODERATE"
                              ? "bg-yellow-500/10 border-yellow-500/25 text-yellow-200"
                              : "bg-emerald-500/10 border-emerald-500/25 text-emerald-300";
                    return (
                      <button
                        key={`${l}-${i}`}
                        type="button"
                        onClick={() => setSelectedCell(active ? null : { l, i })}
                        title={`Likelihood ${l} × Impact ${i} = ${l * i} (${band})`}
                        className={`h-12 rounded-lg border text-xs font-mono flex flex-col items-center justify-center transition-all ${tone} ${
                          active ? "ring-2 ring-amber-400 scale-[1.03]" : "hover:opacity-90"
                        }`}
                      >
                        <span className="font-bold">{count > 0 ? count : "·"}</span>
                        <span className="text-[9px] opacity-65">
                          {l * i}
                          {band === "SEVERE_LOW_PROBABILITY" ? "!" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="grid grid-cols-6 gap-1.5 text-[11px] font-mono text-slate-400 text-center pt-1">
                <span />
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i}>I{i}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="aece-panel p-4 space-y-2 text-[11px] bg-card/85 backdrop-blur-xl">
            <p className="aece-label text-amber-400">Documented Scale Anchors</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="font-semibold text-white mb-1">Likelihood (1–5)</p>
                {LIKELIHOOD_ANCHORS.map((a) => (
                  <p key={a.level} className="text-slate-400">
                    <span className="font-mono text-slate-200">L{a.level}</span> {a.label}: {a.guidance}
                  </p>
                ))}
              </div>
              <div>
                <p className="font-semibold text-white mb-1">Impact (1–5)</p>
                {IMPACT_ANCHORS.map((a) => (
                  <p key={a.level} className="text-slate-400">
                    <span className="font-mono text-slate-200">I{a.level}</span> {a.label}: {a.guidance}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="xl:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SectionTitle title="Persisted Risk Register" />
              <select
                aria-label="Filter by mitigation status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | MitigationStatus)}
                className="h-8 rounded-lg bg-background/80 border border-white/10 px-2.5 text-xs text-foreground"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="MITIGATED">MITIGATED</option>
              </select>
            </div>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search title, category, or owner..."
              className="w-full sm:w-64"
            />
          </div>
          <DataGrid
            columns={columns}
            data={filtered}
            rowKey={(row) => row.id}
            onRowClick={openInspector}
            emptyState={
              <EmptyView
                icon={<ShieldAlert className="w-5 h-5" />}
                title="No persisted risks in this workspace"
                description="Log an operational or ethical risk item to persist it in SQLite and track mitigation status."
                action={
                  canCreate ? (
                    <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
                      <Plus className="w-3.5 h-3.5 mr-1.5" />
                      Log Risk Item
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </section>
      </div>

      {/* Create Risk Drawer */}
      <InspectorDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Log Persistent Risk Item"
        subtitle="Saved to SQLite (/api/v1/risks) with audit trail entry"
      >
        <form onSubmit={(e) => void handleAddRisk(e)} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300">
              {formError}
            </div>
          )}
          <Field label="Risk Title" htmlFor="rsk-title" required>
            <input
              id="rsk-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Rare catastrophic misdiagnosis on pediatric edge cases"
              className="aece-input"
            />
          </Field>
          <Field label="Description" htmlFor="rsk-desc">
            <textarea
              id="rsk-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Failure mechanism and affected stakeholders..."
              className="aece-input"
            />
          </Field>
          <Field label="Linked AI System (Optional)" htmlFor="rsk-sys">
            <select
              id="rsk-sys"
              value={linkedSystemId}
              onChange={(e) => setLinkedSystemId(e.target.value)}
              className="aece-input"
            >
              <option value="">Workspace-level (unlinked)</option>
              {(systemsQuery.data?.systems ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.riskTier})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Risk Domain" htmlFor="rsk-cat">
              <select
                id="rsk-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="aece-input"
              >
                {RISK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="NIST AI RMF Function" htmlFor="rsk-nist">
              <select
                id="rsk-nist"
                value={nistFunction}
                onChange={(e) => setNistFunction(e.target.value as NistRmfFunction)}
                className="aece-input"
              >
                <option value="GOVERN">GOVERN</option>
                <option value="MAP">MAP</option>
                <option value="MEASURE">MEASURE</option>
                <option value="MANAGE">MANAGE</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Risk Owner" htmlFor="rsk-owner" required>
              <input id="rsk-owner" type="text" value={owner} onChange={(e) => setOwner(e.target.value)} className="aece-input" />
            </Field>
            <Field label="Evidence Reference" htmlFor="rsk-ev">
              <input id="rsk-ev" type="text" value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} placeholder="Audit or test ref" className="aece-input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Inherent Likelihood (${inherentLikelihood}/5)`} htmlFor="rsk-il">
              <input id="rsk-il" type="range" min={1} max={5} value={inherentLikelihood} onChange={(e) => setInherentLikelihood(Number(e.target.value))} className="w-full" />
            </Field>
            <Field label={`Inherent Impact (${inherentImpact}/5)`} htmlFor="rsk-ii">
              <input id="rsk-ii" type="range" min={1} max={5} value={inherentImpact} onChange={(e) => setInherentImpact(Number(e.target.value))} className="w-full" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Residual Likelihood (${residualLikelihood}/5)`} htmlFor="rsk-rl">
              <input id="rsk-rl" type="range" min={1} max={5} value={residualLikelihood} onChange={(e) => setResidualLikelihood(Number(e.target.value))} className="w-full" />
            </Field>
            <Field label={`Residual Impact (${residualImpact}/5)`} htmlFor="rsk-ri">
              <input id="rsk-ri" type="range" min={1} max={5} value={residualImpact} onChange={(e) => setResidualImpact(Number(e.target.value))} className="w-full" />
            </Field>
          </div>
          <Field label="Mitigation Action" htmlFor="rsk-mit" required>
            <textarea id="rsk-mit" rows={3} value={mitigation} onChange={(e) => setMitigation(e.target.value)} className="aece-input" />
          </Field>
          <Button type="submit" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Persisting Risk..." : "Save Risk to Workspace"}
          </Button>
        </form>
      </InspectorDrawer>

      {/* Edit & Status Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(drawerRisk)}
        onOpenChange={(open) => !open && setDrawerRisk(null)}
        title={drawerRisk?.title ?? "Risk Detail"}
        subtitle={drawerRisk ? `RSK-${drawerRisk.id} · ${drawerRisk.category} · ${drawerRisk.nistFunction}` : undefined}
      >
        {drawerRisk && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Inherent Risk</p>
                <p className="font-mono text-sm font-bold text-white mt-1">
                  {drawerRisk.likelihood}×{drawerRisk.impact} = {drawerRisk.inherentScore} ({drawerRisk.inherentSeverity})
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Residual Risk</p>
                <p className="font-mono text-sm font-bold text-amber-300 mt-1">
                  {drawerRisk.residualLikelihood}×{drawerRisk.residualImpact} = {drawerRisk.residualScore} ({drawerRisk.residualSeverity})
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="aece-label">Mitigation Status Workflow</p>
              <div className="flex flex-wrap gap-2">
                {(["OPEN", "IN_PROGRESS", "MITIGATED"] as const).map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    disabled={!canEdit || updateMutation.isPending}
                    variant={drawerRisk.status === s ? "default" : "outline"}
                    onClick={() => void handleStatusChange(drawerRisk.id, s)}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <Field label="Owner" htmlFor="edit-rsk-owner">
                <input
                  id="edit-rsk-owner"
                  type="text"
                  disabled={!canEdit}
                  value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  className="aece-input"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Residual Likelihood (${editResL}/5)`} htmlFor="edit-rl">
                  <input id="edit-rl" type="range" min={1} max={5} disabled={!canEdit} value={editResL} onChange={(e) => setEditResL(Number(e.target.value))} className="w-full" />
                </Field>
                <Field label={`Residual Impact (${editResI}/5)`} htmlFor="edit-ri">
                  <input id="edit-ri" type="range" min={1} max={5} disabled={!canEdit} value={editResI} onChange={(e) => setEditResI(Number(e.target.value))} className="w-full" />
                </Field>
              </div>
              <Field label="Mitigation Plan" htmlFor="edit-rsk-mit">
                <textarea
                  id="edit-rsk-mit"
                  rows={2}
                  disabled={!canEdit}
                  value={editMitigation}
                  onChange={(e) => setEditMitigation(e.target.value)}
                  className="aece-input"
                />
              </Field>
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canEdit || updateMutation.isPending}
                  onClick={() => void handleSaveEdits()}
                >
                  {updateMutation.isPending ? "Saving..." : "Save Risk Edits"}
                </Button>
                {canDelete && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-red-400 border-red-500/30 hover:bg-red-500/10"
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Delete
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <p className="aece-label">Persisted Review &amp; Change History</p>
              {drawerRisk.history.map((h, idx) => (
                <p key={idx} className="font-mono text-slate-400">
                  • {h}
                </p>
              ))}
            </div>
          </div>
        )}
      </InspectorDrawer>

      <ConfirmModal
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Risk Record"
        description={`Permanently delete RSK-${drawerRisk?.id ?? ""}? An immutable audit entry will be recorded.`}
        confirmLabel="Delete Risk"
        destructive
        isPending={deleteMutation.isPending}
        onConfirm={() => void handleDeleteRisk()}
      />
    </PageShell>
  );
}
