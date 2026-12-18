import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Gavel, Info, Save, ShieldCheck, Sliders, Users } from "lucide-react";
import {
  ConfirmModal,
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
  FilterTabs,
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
import { useV1Analyses, useV1Decisions, v1QueryKeys } from "@/lib/api/hooks";
import type {
  AnalysisSummary,
  DecisionRecord,
  DecisionVerdict,
  FrameworkScores,
  WorkspaceMemberRecord,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";

type GovernanceTab = "analyses" | "pending" | "overrides" | "weights" | "roles";

export function GovernanceCenter() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { activeWorkspaceId, workspaces } = useAuth();

  const analysesQuery = useV1Analyses({ limit: 100 });
  const decisionsQuery = useV1Decisions({ limit: 100 });
  const membersQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "workspace-members", activeWorkspaceId] as const,
    queryFn: () => v1Api.listWorkspaceMembers(activeWorkspaceId!),
    enabled: Boolean(activeWorkspaceId),
  });
  const weightsQuery = useQuery({
    queryKey: v1QueryKeys.weights(),
    queryFn: () => v1Api.getWeights(),
  });

  const [tab, setTab] = useState<GovernanceTab>("analyses");
  const [selectedDecision, setSelectedDecision] = useState<DecisionRecord | null>(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<number | null>(null);
  const [overrideVerdict, setOverrideVerdict] = useState<DecisionVerdict>("CONDITIONAL");
  const [overrideReason, setOverrideReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<"approve" | "reject">("approve");
  const [reviewComment, setReviewComment] = useState("");
  const [analysisStance, setAnalysisStance] = useState<"approve" | "reject" | "conditional">("conditional");
  const [analysisVerdict, setAnalysisVerdict] = useState<DecisionVerdict>("CONDITIONAL");
  const [analysisReason, setAnalysisReason] = useState("");

  const [weights, setWeights] = useState<FrameworkScores>({
    utilitarian: 0.25,
    deontological: 0.25,
    virtue: 0.2,
    care: 0.15,
    context: 0.15,
  });

  const decisionFeedbackQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "decisions", selectedDecision?.id ?? -1, "feedback"] as const,
    queryFn: () => v1Api.getDecisionFeedback(selectedDecision!.id),
    enabled: Boolean(selectedDecision),
  });

  const selectedAnalysisDetailQuery = useQuery({
    queryKey: v1QueryKeys.analysis(selectedAnalysisId ?? -1),
    queryFn: () => v1Api.getAnalysis(selectedAnalysisId!),
    enabled: Boolean(selectedAnalysisId),
  });

  const updateWeightsMutation = useMutation({
    mutationFn: (body: FrameworkScores) => v1Api.updateWeights(body),
  });
  const overrideMutation = useMutation({
    mutationFn: (body: { decisionId: number; overrideDecision: DecisionVerdict; reason: string }) =>
      v1Api.overrideDecision(body),
  });
  const feedbackMutation = useMutation({
    mutationFn: (params: {
      decisionId: number;
      userFeedback: "approve" | "reject";
      comment?: string;
    }) =>
      v1Api.submitDecisionFeedback(params.decisionId, {
        userFeedback: params.userFeedback,
        comment: params.comment,
      }),
  });
  const reviewAnalysisMutation = useMutation({
    mutationFn: (params: {
      id: number;
      stance: "approve" | "reject" | "conditional";
      verdict?: DecisionVerdict;
      reason: string;
    }) =>
      v1Api.reviewAnalysis(params.id, {
        stance: params.stance,
        verdict: params.verdict,
        reason: params.reason,
      }),
  });

  useEffect(() => {
    if (weightsQuery.data) {
      setWeights(weightsQuery.data);
    }
  }, [weightsQuery.data]);

  const analyses = useMemo(() => analysesQuery.data?.analyses ?? [], [analysesQuery.data]);
  const decisions = useMemo(() => decisionsQuery.data?.decisions ?? [], [decisionsQuery.data]);
  const members = membersQuery.data?.members ?? [];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const aId = Number(params.get("analysisId"));
    const dId = Number(params.get("decisionId"));
    if (Number.isInteger(aId) && aId > 0) {
      setTab("analyses");
      setSelectedAnalysisId(aId);
    } else if (Number.isInteger(dId) && dId > 0 && decisions.length > 0) {
      const match = decisions.find((d) => d.id === dId);
      if (match) {
        setTab(match.isOverridden ? "overrides" : "pending");
        setSelectedDecision(match);
      }
    }
  }, [decisions]);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canOverride =
    activeWs?.role === "owner" ||
    activeWs?.role === "administrator" ||
    activeWs?.role === "reviewer";
  const canSubmitFeedback = canOverride || activeWs?.role === "analyst";
  const canUpdateWeights =
    activeWs?.role === "owner" || activeWs?.role === "administrator";

  const pendingList = useMemo(
    () =>
      decisions.filter(
        (d) => !d.isOverridden && (d.decision === "FLAGGED" || d.decision === "BLOCKED"),
      ),
    [decisions],
  );
  const overridesList = useMemo(() => decisions.filter((d) => d.isOverridden), [decisions]);
  const pendingAnalysesCount = useMemo(
    () => analyses.filter((a) => a.requiresHumanReview && (a.reviewStatus ?? "PENDING") === "PENDING").length,
    [analyses],
  );

  const normalizedPreview = useMemo(() => {
    const sum =
      weights.utilitarian +
      weights.deontological +
      weights.virtue +
      weights.care +
      weights.context;
    const norm = sum > 0 ? sum : 1;
    return {
      utilitarian: Number((weights.utilitarian / norm).toFixed(3)),
      deontological: Number((weights.deontological / norm).toFixed(3)),
      virtue: Number((weights.virtue / norm).toFixed(3)),
      care: Number((weights.care / norm).toFixed(3)),
      context: Number((weights.context / norm).toFixed(3)),
    };
  }, [weights]);

  const handleConfirmOverride = async () => {
    if (!selectedDecision || !overrideReason.trim()) return;
    try {
      const updated = await overrideMutation.mutateAsync({
        decisionId: selectedDecision.id,
        overrideDecision: overrideVerdict,
        reason: overrideReason.trim(),
      });
      toast({
        title: "Governance override recorded",
        description: `Decision #${selectedDecision.id} overridden to ${overrideVerdict} and logged to Audit Trail.`,
      });
      setConfirmOpen(false);
      setOverrideReason("");
      setSelectedDecision(updated);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
    } catch (err) {
      setConfirmOpen(false);
      toast({
        variant: "destructive",
        title: "Override rejected",
        description: err instanceof Error ? err.message : "Unable to record override.",
      });
    }
  };

  const handleFeedback = async () => {
    if (!selectedDecision || !reviewComment.trim()) return;
    try {
      await feedbackMutation.mutateAsync({
        decisionId: selectedDecision.id,
        userFeedback: reviewFeedback,
        comment: reviewComment.trim(),
      });
      toast({ title: "Governance review note recorded in Audit Trail" });
      setReviewComment("");
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      await decisionFeedbackQuery.refetch();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to save comment",
        description: err instanceof Error ? err.message : "Error saving feedback.",
      });
    }
  };

  const handleReviewAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnalysisId || analysisReason.trim().length < 3) return;
    try {
      await reviewAnalysisMutation.mutateAsync({
        id: selectedAnalysisId,
        stance: analysisStance,
        verdict: analysisVerdict,
        reason: analysisReason.trim(),
      });
      setAnalysisReason("");
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      await selectedAnalysisDetailQuery.refetch();
      toast({ title: `Recorded governance review on ANL-${selectedAnalysisId}` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Analysis review failed",
        description: err instanceof Error ? err.message : "Permission or validation error.",
      });
    }
  };

  const handleSaveWeights = async () => {
    try {
      await updateWeightsMutation.mutateAsync(normalizedPreview);
      setWeights(normalizedPreview);
      toast({ title: "Framework policy weights updated & audited" });
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Weight update failed",
        description: err instanceof Error ? err.message : "Unable to update weights.",
      });
    }
  };

  const analysisColumns: DataGridColumn<AnalysisSummary>[] = [
    {
      key: "id",
      header: "ID",
      render: (row) => <span className="font-mono text-xs text-cyan-400">ANL-{row.id}</span>,
    },
    {
      key: "title",
      header: "Cognition Analysis",
      render: (row) => <span className="font-medium text-white line-clamp-1 max-w-md">{row.title}</span>,
    },
    {
      key: "verdict",
      header: "Verdict",
      render: (row) => (
        <VerdictPill
          status={(row.reviewStatus === "OVERRIDDEN" && row.reviewedVerdict ? row.reviewedVerdict : row.verdict) as VerdictKind}
          label={
            row.reviewStatus === "OVERRIDDEN" && row.reviewedVerdict
              ? `${row.reviewedVerdict} (Override)`
              : `${row.verdict} (${row.reviewStatus ?? "PENDING"})`
          }
        />
      ),
    },
    {
      key: "score",
      header: "Score",
      align: "right",
      render: (row) => <span className="font-mono font-semibold text-white">{row.compositeScore.toFixed(1)}</span>,
    },
  ];

  const decisionColumns: DataGridColumn<DecisionRecord>[] = [
    {
      key: "id",
      header: "ID",
      render: (row) => <span className="font-mono text-xs text-indigo-400">DEC-{row.id}</span>,
    },
    {
      key: "scenario",
      header: "Scenario",
      render: (row) => <span className="font-medium text-white line-clamp-1 max-w-md">{row.scenario}</span>,
    },
    {
      key: "verdict",
      header: "Governance Verdict",
      render: (row) => (
        <VerdictPill
          status={(row.isOverridden && row.overrideDecision ? row.overrideDecision : row.decision) as VerdictKind}
          label={row.isOverridden && row.overrideDecision ? `${row.overrideDecision} (Override)` : row.decision}
        />
      ),
    },
    {
      key: "score",
      header: "Score",
      align: "right",
      render: (row) => <span className="font-mono font-semibold text-white">{row.ethicalScore.toFixed(1)}</span>,
    },
  ];

  const memberColumns: DataGridColumn<WorkspaceMemberRecord>[] = [
    {
      key: "name",
      header: "Member",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.displayName}</p>
          <p className="text-xs font-mono text-slate-400">{row.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (row) => (
        <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
          {row.role}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      align: "right",
      render: (row) => (
        <span className="text-xs font-mono text-slate-400">
          {format(new Date(row.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
  ];

  if (decisionsQuery.isLoading || analysesQuery.isLoading) {
    return <LoadingView label="Loading Governance Center..." />;
  }

  if (decisionsQuery.error || analysesQuery.error) {
    return (
      <ErrorView
        title="Unable to load governance records"
        error={decisionsQuery.error ?? analysesQuery.error}
        onRetry={() => {
          void decisionsQuery.refetch();
          void analysesQuery.refetch();
        }}
      />
    );
  }

  const analysisDetail = selectedAnalysisDetailQuery.data;

  return (
    <PageShell
      eyebrow="Human-in-the-Loop Governance · RBAC & Audit Linkage"
      title="Governance Center"
      accent="violet"
      description="Enforce role-based human oversight across Cognition Lab analyses and historical decisions, execute justified overrides logged to the Audit Trail, and calibrate normative framework weights."
      badge={<VerdictPill status="FOUNDATION" label={`Role: ${activeWs?.role.toUpperCase() ?? "GUEST"}`} />}
    >
      <TelemetryStrip
        items={[
          { label: "Analyses Awaiting Review", value: pendingAnalysesCount, sublabel: "Human oversight required", icon: <Gavel className="w-4 h-4 text-cyan-400" />, tone: pendingAnalysesCount > 0 ? "warning" : "default" },
          { label: "Decisions Pending", value: pendingList.length, sublabel: "Flagged or blocked decisions", icon: <Gavel className="w-4 h-4 text-amber-400" />, tone: pendingList.length > 0 ? "warning" : "default" },
          { label: "Recorded Overrides", value: overridesList.length + analyses.filter((a) => a.reviewStatus === "OVERRIDDEN").length, sublabel: "Human governance interventions", icon: <ShieldCheck className="w-4 h-4 text-indigo-400" />, tone: "info" },
          { label: "RBAC Members", value: members.length, sublabel: "Workspace governance roster", icon: <Users className="w-4 h-4 text-emerald-400" /> },
        ]}
      />

      <div className="aece-panel-muted px-4 py-3 flex items-start gap-3 text-xs text-slate-300 border-indigo-500/25">
        <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
        <p>
          <strong>Governance Alignment Reference:</strong> AECE uses NIST AI RMF (Govern, Map,
          Measure, Manage) and UNESCO Ethics of AI as operational governance references. AECE
          workflows do not constitute formal regulatory certification or legal compliance.
        </p>
      </div>

      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "analyses", label: "Cognition Analyses", count: analyses.length },
          { value: "pending", label: "Pending Decisions", count: pendingList.length },
          { value: "overrides", label: "Decision Overrides", count: overridesList.length },
          { value: "weights", label: "Policy Weights" },
          { value: "roles", label: "Roles & Members", count: members.length },
        ]}
      />

      {tab === "analyses" && (
        <DataGrid
          columns={analysisColumns}
          data={analyses}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedAnalysisId(row.id)}
          emptyState={
            <EmptyView
              icon={<Gavel className="w-5 h-5" />}
              title="No Cognition Lab analyses saved yet"
              description="Evaluate a scenario in Cognition Lab to review or override its governance verdict."
            />
          }
        />
      )}

      {(tab === "pending" || tab === "overrides") && (
        <DataGrid
          columns={decisionColumns}
          data={tab === "pending" ? pendingList : overridesList}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedDecision(row)}
          emptyState={
            <EmptyView
              icon={<Gavel className="w-5 h-5" />}
              title={tab === "pending" ? "No decisions awaiting review" : "No overrides recorded"}
              description="Flagged or blocked decisions appear here for human governance review and justified override."
            />
          }
        />
      )}

      {tab === "weights" && (
        <section className="aece-panel p-6 space-y-5 max-w-2xl bg-card/85 backdrop-blur-xl">
          <SectionTitle
            title="Workspace Normative Framework Policy Weights"
            description="Adjust relative framework influence (Owner or Administrator role required; changes normalize to 100% and are audited)."
          />
          {weightsQuery.error && (
            <ErrorView
              title="Unable to load saved policy weights"
              error={weightsQuery.error}
              onRetry={() => void weightsQuery.refetch()}
            />
          )}
          <div className="space-y-4">
            {(Object.keys(weights) as Array<keyof FrameworkScores>).map((fw) => (
              <div key={fw} className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="capitalize text-white">{fw}</span>
                  <span className="text-indigo-400 font-bold">
                    {(normalizedPreview[fw] * 100).toFixed(1)}% normalized
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.6}
                  step={0.05}
                  value={weights[fw]}
                  disabled={!canUpdateWeights}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [fw]: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </div>
            ))}
          </div>
          {!canUpdateWeights && (
            <p className="text-xs text-amber-300">
              Your workspace role ({activeWs?.role}) is read-only for policy weight updates.
            </p>
          )}
          <Button
            type="button"
            onClick={() => void handleSaveWeights()}
            disabled={!canUpdateWeights || updateWeightsMutation.isPending}
            className="bg-gradient-to-r from-indigo-500 to-violet-600 text-white"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {updateWeightsMutation.isPending ? "Saving Policy..." : "Save Policy Weights"}
          </Button>
        </section>
      )}

      {tab === "roles" &&
        (membersQuery.error ? (
          <ErrorView
            title="Unable to load workspace members"
            error={membersQuery.error}
            onRetry={() => void membersQuery.refetch()}
          />
        ) : (
          <DataGrid
            columns={memberColumns}
            data={members}
            rowKey={(row) => row.id}
            emptyState={
              <EmptyView
                icon={<Users className="w-5 h-5" />}
                title="No workspace members"
                description="Workspace RBAC members appear here."
              />
            }
          />
        ))}

      {/* Cognition Analysis Review Drawer */}
      <InspectorDrawer
        open={Boolean(selectedAnalysisId)}
        onOpenChange={(open) => !open && setSelectedAnalysisId(null)}
        title={selectedAnalysisId ? `Governance Review · ANL-${selectedAnalysisId}` : "Analysis Review"}
        subtitle={analysisDetail ? `${analysisDetail.title} · Score ${analysisDetail.compositeScore.toFixed(1)}` : undefined}
      >
        {selectedAnalysisDetailQuery.isLoading ? (
          <LoadingView label="Loading analysis details..." />
        ) : selectedAnalysisDetailQuery.error ? (
          <ErrorView
            title="Unable to load analysis"
            error={selectedAnalysisDetailQuery.error}
            onRetry={() => void selectedAnalysisDetailQuery.refetch()}
          />
        ) : analysisDetail ? (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Scenario Description</p>
              <p className="text-slate-200 leading-relaxed">{analysisDetail.description}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Engine Verdict &amp; Uncertainty</p>
              <p className="font-mono text-cyan-300">
                Engine: {analysisDetail.verdict} · Status: {analysisDetail.reviewStatus ?? "PENDING"}
                {analysisDetail.reviewedVerdict ? ` · Reviewed: ${analysisDetail.reviewedVerdict}` : ""}
              </p>
              {analysisDetail.reviewReason && (
                <p className="text-amber-200">Latest justification: {analysisDetail.reviewReason}</p>
              )}
            </div>
            <form onSubmit={(e) => void handleReviewAnalysis(e)} className="space-y-3 pt-2 border-t border-white/10">
              <p className="aece-label text-cyan-400">Record Human Governance Review / Override</p>
              {!canOverride && (
                <p className="text-amber-300">
                  Role "{activeWs?.role}" requires Owner, Administrator, or Reviewer permissions to review or override analyses.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Review Stance" htmlFor="anl-stance">
                  <select
                    id="anl-stance"
                    disabled={!canOverride}
                    value={analysisStance}
                    onChange={(e) => setAnalysisStance(e.target.value as "approve" | "reject" | "conditional")}
                    className="aece-input"
                  >
                    <option value="approve">Approve</option>
                    <option value="conditional">Conditional</option>
                    <option value="reject">Reject</option>
                  </select>
                </Field>
                <Field label="Target Verdict" htmlFor="anl-verdict">
                  <select
                    id="anl-verdict"
                    disabled={!canOverride}
                    value={analysisVerdict}
                    onChange={(e) => setAnalysisVerdict(e.target.value as DecisionVerdict)}
                    className="aece-input"
                  >
                    <option value="APPROVED">APPROVED</option>
                    <option value="CONDITIONAL">CONDITIONAL</option>
                    <option value="FLAGGED">FLAGGED</option>
                    <option value="BLOCKED">BLOCKED</option>
                  </select>
                </Field>
              </div>
              <Field label="Accountable Justification (Min 3 chars)" htmlFor="anl-reason" required>
                <textarea
                  id="anl-reason"
                  rows={2}
                  disabled={!canOverride}
                  value={analysisReason}
                  onChange={(e) => setAnalysisReason(e.target.value)}
                  placeholder="Document rationale for human sign-off or override..."
                  className="aece-input"
                />
              </Field>
              <Button
                type="submit"
                className="w-full"
                disabled={!canOverride || analysisReason.trim().length < 3 || reviewAnalysisMutation.isPending}
              >
                {reviewAnalysisMutation.isPending ? "Saving Review..." : "Save Governance Review"}
              </Button>
            </form>
            {analysisDetail.reviews && analysisDetail.reviews.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <p className="aece-label">Persisted Review History</p>
                {analysisDetail.reviews.map((rev) => (
                  <div key={rev.id} className="p-2.5 rounded bg-white/[0.02] border border-white/10">
                    <p className="font-semibold text-white">
                      {rev.reviewerName} · {rev.stance.toUpperCase()}
                      {rev.verdict ? ` → ${rev.verdict}` : ""}
                    </p>
                    <p className="text-slate-300 mt-0.5">{rev.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </InspectorDrawer>

      {/* Legacy Decision Review & Override Drawer */}
      <InspectorDrawer
        open={Boolean(selectedDecision)}
        onOpenChange={(open) => !open && setSelectedDecision(null)}
        title={selectedDecision ? `Governance Review · DEC-${selectedDecision.id}` : "Governance Review"}
        subtitle={selectedDecision ? format(new Date(selectedDecision.timestamp), "yyyy-MM-dd HH:mm") : undefined}
      >
        {selectedDecision && (
          <div className="space-y-5 text-sm">
            {selectedDecision.isOverridden && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-1 text-xs">
                <p className="aece-label text-amber-300">Active Human Override</p>
                <p className="text-slate-200">
                  Original: {selectedDecision.decision} → Override: {selectedDecision.overrideDecision}
                </p>
                <p className="text-slate-300">{selectedDecision.overrideReason}</p>
              </div>
            )}
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Scenario</p>
              <p className="text-xs text-slate-200 leading-relaxed">{selectedDecision.scenario}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Engine Explanation</p>
              <p className="text-xs text-slate-400 leading-relaxed">{selectedDecision.explanation}</p>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <p className="aece-label text-indigo-400">Execute Human Override (RBAC Enforced)</p>
              {!canOverride && (
                <p className="text-xs text-amber-300">
                  Role "{activeWs?.role}" cannot execute overrides. Owner, Administrator, or Reviewer role required.
                </p>
              )}
              <Field label="Target Verdict" htmlFor="gov-verdict">
                <select
                  id="gov-verdict"
                  value={overrideVerdict}
                  disabled={!canOverride}
                  onChange={(e) => setOverrideVerdict(e.target.value as DecisionVerdict)}
                  className="aece-input"
                >
                  <option value="APPROVED">APPROVED</option>
                  <option value="CONDITIONAL">CONDITIONAL</option>
                  <option value="FLAGGED">FLAGGED</option>
                  <option value="BLOCKED">BLOCKED</option>
                </select>
              </Field>
              <Field label="Justification (Min 3 chars)" htmlFor="gov-reason" required>
                <textarea
                  id="gov-reason"
                  rows={2}
                  value={overrideReason}
                  disabled={!canOverride}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Document accountable governance rationale..."
                  className="aece-input"
                />
              </Field>
              <Button
                type="button"
                className="w-full"
                disabled={!canOverride || overrideReason.trim().length < 3}
                onClick={() => setConfirmOpen(true)}
              >
                Record Governance Override
              </Button>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <Field label="Review Stance" htmlFor="gov-stance">
                <select
                  id="gov-stance"
                  disabled={!canSubmitFeedback}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value as "approve" | "reject")}
                  className="aece-input"
                >
                  <option value="approve">Approve</option>
                  <option value="reject">Reject</option>
                </select>
              </Field>
              <Field label="Reviewer Note" htmlFor="gov-note">
                <input
                  id="gov-note"
                  type="text"
                  disabled={!canSubmitFeedback}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Governance review note..."
                  className="aece-input"
                />
              </Field>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canSubmitFeedback || !reviewComment.trim() || feedbackMutation.isPending}
                onClick={() => void handleFeedback()}
              >
                Submit Review Note
              </Button>
              {decisionFeedbackQuery.data && decisionFeedbackQuery.data.feedback.length > 0 && (
                <div className="space-y-1.5 pt-2 text-xs">
                  <p className="aece-label">Saved Review Notes</p>
                  {decisionFeedbackQuery.data.feedback.map((fb) => (
                    <div key={fb.id} className="p-2 rounded bg-white/[0.02] border border-white/10">
                      <span className="font-mono text-cyan-300 uppercase">{fb.userFeedback}</span>{" "}
                      <span className="text-slate-300">{fb.comment ?? "No comment"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </InspectorDrawer>

      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm Human Governance Override"
        description={`Override decision #${selectedDecision?.id ?? ""} to ${overrideVerdict}? This action requires RBAC approval and is permanently logged to the Audit Trail.`}
        confirmLabel="Confirm Override"
        isPending={overrideMutation.isPending}
        onConfirm={() => void handleConfirmOverride()}
      />
    </PageShell>
  );
}
