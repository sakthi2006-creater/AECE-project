import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "wouter";
import { Cpu, ExternalLink, Layers, Plus, Save, ShieldAlert } from "lucide-react";
import {
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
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
import { useToast } from "@/hooks/use-toast";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import type { AiSystemRecord } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { isSafeHttpUrl } from "@/lib/safeUrl";

type RiskFilter = "ALL" | "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

function riskToVerdict(tier: AiSystemRecord["riskTier"]): VerdictKind {
  switch (tier) {
    case "LOW":
      return "APPROVED";
    case "MODERATE":
      return "CONDITIONAL";
    case "HIGH":
      return "FLAGGED";
    case "CRITICAL":
      return "BLOCKED";
  }
}

export function AiSystemRegistry() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { workspaces, activeWorkspaceId } = useAuth();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canAuthor =
    activeWs?.role === "owner" || activeWs?.role === "administrator" || activeWs?.role === "analyst";

  const systemsQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems"] as const,
    queryFn: () => v1Api.listAiSystems(),
  });

  const createMutation = useMutation({
    mutationFn: (body: Parameters<typeof v1Api.createAiSystem>[0]) => v1Api.createAiSystem(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...v1QueryKeys.all, "ai-systems"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (params: { id: number; body: Parameters<typeof v1Api.updateAiSystem>[1] }) =>
      v1Api.updateAiSystem(params.id, params.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...v1QueryKeys.all, "ai-systems"] });
    },
  });

  const [riskFilter, setRiskFilter] = useState<RiskFilter>("ALL");
  const [envFilter, setEnvFilter] = useState<"ALL" | "SANDBOX" | "STAGING" | "PRODUCTION">("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AiSystemRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [domain, setDomain] = useState("Healthcare");
  const [riskTier, setRiskTier] = useState<"LOW" | "MODERATE" | "HIGH" | "CRITICAL">("MODERATE");
  const [deploymentStatus, setDeploymentStatus] = useState<"SANDBOX" | "STAGING" | "PRODUCTION">("STAGING");
  const [docUrl, setDocUrl] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editRiskTier, setEditRiskTier] = useState<AiSystemRecord["riskTier"]>("MODERATE");
  const [editDeploy, setEditDeploy] = useState<AiSystemRecord["deploymentStatus"]>("STAGING");
  const [editLifecycle, setEditLifecycle] = useState<AiSystemRecord["lifecycleStatus"]>("ACTIVE");

  useEffect(() => {
    if (selected) {
      setEditRiskTier(selected.riskTier);
      setEditDeploy(selected.deploymentStatus);
      setEditLifecycle(selected.lifecycleStatus);
    }
  }, [selected]);

  const systems = systemsQuery.data?.systems ?? [];

  const filtered = useMemo(() => {
    return systems.filter((s) => {
      if (riskFilter !== "ALL" && s.riskTier !== riskFilter) return false;
      if (envFilter !== "ALL" && s.deploymentStatus !== envFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.purpose.toLowerCase().includes(q)
      );
    });
  }, [systems, riskFilter, envFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !purpose.trim() || !ownerName.trim()) {
      setFormError("System name, purpose, and accountable owner are required.");
      return;
    }
    if (docUrl.trim() && !isSafeHttpUrl(docUrl.trim())) {
      setFormError("Documentation URL must start with http:// or https://.");
      return;
    }
    setFormError(null);
    try {
      await createMutation.mutateAsync({
        name: name.trim(),
        purpose: purpose.trim(),
        ownerName: ownerName.trim(),
        domain: domain.trim() || "general",
        riskTier,
        deploymentStatus,
        documentationUrl: docUrl.trim() || undefined,
      });
      toast({ title: "AI system registered & logged to Audit Trail" });
      setName("");
      setPurpose("");
      setOwnerName("");
      setDocUrl("");
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to register AI system.");
    }
  };

  const handleSaveSystemUpdate = async () => {
    if (!selected) return;
    try {
      const updated = await updateMutation.mutateAsync({
        id: selected.id,
        body: {
          riskTier: editRiskTier,
          deploymentStatus: editDeploy,
          lifecycleStatus: editLifecycle,
        },
      });
      setSelected(updated);
      toast({ title: "AI system governance classification updated" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: err instanceof Error ? err.message : "Unable to update AI system.",
      });
    }
  };

  const columns: DataGridColumn<AiSystemRecord>[] = [
    {
      key: "name",
      header: "AI System",
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.name}</p>
          <p className="text-xs text-slate-400 line-clamp-1 max-w-md">{row.purpose}</p>
        </div>
      ),
    },
    {
      key: "domain",
      header: "Domain",
      render: (row) => (
        <span className="text-xs text-sky-300 font-mono">{row.domain}</span>
      ),
    },
    {
      key: "ownerName",
      header: "Accountable Owner",
      render: (row) => <span className="text-xs text-slate-300">{row.ownerName}</span>,
    },
    {
      key: "riskTier",
      header: "Risk Classification",
      render: (row) => <VerdictPill status={riskToVerdict(row.riskTier)} label={row.riskTier} />,
    },
    {
      key: "deploymentStatus",
      header: "Environment",
      render: (row) => (
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-cyan-300">
          {row.deploymentStatus}
        </span>
      ),
    },
    {
      key: "lifecycle",
      header: "Lifecycle",
      render: (row) => (
        <span className="text-[11px] font-mono text-slate-400">{row.lifecycleStatus}</span>
      ),
    },
    {
      key: "updatedAt",
      header: "Updated",
      align: "right",
      render: (row) => (
        <span className="text-xs font-mono text-slate-400">
          {format(new Date(row.updatedAt), "MMM d, yyyy")}
        </span>
      ),
    },
  ];

  if (systemsQuery.isLoading) {
    return <LoadingView label="Loading AI System Registry..." />;
  }

  if (systemsQuery.error) {
    return (
      <ErrorView
        title="Unable to load AI System Registry"
        error={systemsQuery.error}
        onRetry={() => void systemsQuery.refetch()}
      />
    );
  }

  const highOrCritical = systems.filter(
    (s) => s.riskTier === "HIGH" || s.riskTier === "CRITICAL",
  ).length;
  const prodCount = systems.filter((s) => s.deploymentStatus === "PRODUCTION").length;

  return (
    <PageShell
      eyebrow="Division 02 · Enterprise AI Inventory & Lifecycle"
      title="AI System Registry"
      accent="cyan"
      description="Catalog governed AI systems, enforce risk classifications, assign accountable owners, and link ethical evaluations."
      badge={<VerdictPill status="FOUNDATION" label="Inventory Ledger Active" />}
      actions={
        canAuthor ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="bg-gradient-to-r from-sky-500 to-cyan-500 text-white"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Register AI System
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
          {
            label: "Registered Systems",
            value: systems.length,
            sublabel: "Persisted via /api/v1/ai-systems",
            icon: <Cpu className="w-4 h-4 text-sky-400" />,
            tone: "info",
          },
          {
            label: "High / Critical Risk",
            value: highOrCritical,
            sublabel: "Elevated governance oversight",
            icon: <ShieldAlert className="w-4 h-4 text-amber-400" />,
            tone: highOrCritical > 0 ? "warning" : "default",
          },
          {
            label: "Production Deployed",
            value: prodCount,
            sublabel: "Live operational AI systems",
            icon: <Layers className="w-4 h-4 text-emerald-400" />,
            tone: "success",
          },
          {
            label: "Active Lifecycle",
            value: systems.filter((s) => s.lifecycleStatus === "ACTIVE").length,
            sublabel: "Continuously monitored",
          },
        ]}
      />

      {/* Classification Breakdown + Environment Filter Bar */}
      <div className="aece-panel p-4 bg-card/80 backdrop-blur-xl flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <FilterTabs
            value={riskFilter}
            onChange={setRiskFilter}
            options={[
              { value: "ALL", label: "All Risks", count: systems.length },
              { value: "LOW", label: "Low" },
              { value: "MODERATE", label: "Moderate" },
              { value: "HIGH", label: "High" },
              { value: "CRITICAL", label: "Critical" },
            ]}
          />
          <select
            aria-label="Filter by environment"
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value as typeof envFilter)}
            className="h-9 rounded-lg bg-background/80 border border-white/10 px-3 text-xs text-foreground"
          >
            <option value="ALL">All Environments</option>
            <option value="SANDBOX">SANDBOX</option>
            <option value="STAGING">STAGING</option>
            <option value="PRODUCTION">PRODUCTION</option>
          </select>
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search systems by name, owner, domain, or purpose..."
          className="w-full xl:w-80"
        />
      </div>

      <DataGrid
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        onRowClick={(row) => setSelected(row)}
        emptyState={
          <EmptyView
            icon={<Cpu className="w-5 h-5" />}
            title="No AI systems registered"
            description="Register your first AI system to track its risk tier, deployment status, owner, and ethical evaluations."
            action={
              canAuthor ? (
                <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Register AI System
                </Button>
              ) : undefined
            }
          />
        }
      />

      {/* Register AI System Drawer */}
      <InspectorDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Register AI System"
        subtitle="Add a governed AI model or decision system to the workspace inventory."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300">
              {formError}
            </div>
          )}
          <Field label="System Name" htmlFor="sys-name" required>
            <input
              id="sys-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., TriageAssist v2.4"
              className="aece-input"
            />
          </Field>
          <Field label="Intended Purpose & Decision Boundary" htmlFor="sys-purpose" required>
            <textarea
              id="sys-purpose"
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Describe decision scope, target population, and human oversight boundaries..."
              className="aece-input"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Accountable Owner" htmlFor="sys-owner" required>
              <input
                id="sys-owner"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Clinical Safety Lead"
                className="aece-input"
              />
            </Field>
            <Field label="Domain" htmlFor="sys-domain">
              <input
                id="sys-domain"
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="aece-input"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Risk Classification" htmlFor="sys-risk">
              <select
                id="sys-risk"
                value={riskTier}
                onChange={(e) => setRiskTier(e.target.value as AiSystemRecord["riskTier"])}
                className="aece-input"
              >
                <option value="LOW">LOW</option>
                <option value="MODERATE">MODERATE</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </Field>
            <Field label="Deployment Environment" htmlFor="sys-dep">
              <select
                id="sys-dep"
                value={deploymentStatus}
                onChange={(e) =>
                  setDeploymentStatus(e.target.value as AiSystemRecord["deploymentStatus"])
                }
                className="aece-input"
              >
                <option value="SANDBOX">SANDBOX</option>
                <option value="STAGING">STAGING</option>
                <option value="PRODUCTION">PRODUCTION</option>
              </select>
            </Field>
          </div>
          <Field label="Model Card / Documentation URL" htmlFor="sys-doc">
            <input
              id="sys-doc"
              type="url"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="https://..."
              className="aece-input"
            />
          </Field>
          <Button type="submit" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Registering..." : "Save to AI System Registry"}
          </Button>
        </form>
      </InspectorDrawer>

      {/* System Inspection Drawer */}
      <InspectorDrawer
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
        title={selected?.name ?? "AI System"}
        subtitle={selected ? `SYS-${selected.id} · ${selected.domain}` : undefined}
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
              <VerdictPill status={riskToVerdict(selected.riskTier)} label={`${selected.riskTier} RISK`} />
              <span className="text-xs font-mono text-cyan-300">
                {selected.deploymentStatus} · {selected.lifecycleStatus}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label">Intended Purpose</p>
              <p className="text-xs text-slate-200 leading-relaxed">{selected.purpose}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Owner</p>
                <p className="font-medium text-white mt-1">{selected.ownerName}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Registered</p>
                <p className="font-mono text-white mt-1">
                  {format(new Date(selected.createdAt), "yyyy-MM-dd")}
                </p>
              </div>
            </div>
            {selected.documentationUrl && (
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-1">
                <p className="aece-label">Documentation URL</p>
                {isSafeHttpUrl(selected.documentationUrl) ? (
                  <a
                    href={selected.documentationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 underline break-all"
                  >
                    {selected.documentationUrl}
                  </a>
                ) : (
                  <span className="text-amber-300 font-mono">Blocked non-HTTP URL</span>
                )}
              </div>
            )}
            {canAuthor && (
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3 text-xs">
                <p className="aece-label text-cyan-400">Governance Status Controls</p>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Edit risk tier"
                    value={editRiskTier}
                    onChange={(e) => setEditRiskTier(e.target.value as AiSystemRecord["riskTier"])}
                    className="aece-input"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MODERATE">MODERATE</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                  <select
                    aria-label="Edit deployment"
                    value={editDeploy}
                    onChange={(e) =>
                      setEditDeploy(e.target.value as AiSystemRecord["deploymentStatus"])
                    }
                    className="aece-input"
                  >
                    <option value="SANDBOX">SANDBOX</option>
                    <option value="STAGING">STAGING</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                  <select
                    aria-label="Edit lifecycle"
                    value={editLifecycle}
                    onChange={(e) =>
                      setEditLifecycle(e.target.value as AiSystemRecord["lifecycleStatus"])
                    }
                    className="aece-input"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="REVIEW">REVIEW</option>
                    <option value="RETIRED">RETIRED</option>
                  </select>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={updateMutation.isPending}
                  onClick={() => void handleSaveSystemUpdate()}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {updateMutation.isPending ? "Saving..." : "Update Classification"}
                </Button>
              </div>
            )}
            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
              <Link href={`/systems/${selected.id}`}>
                <Button type="button" variant="outline" size="sm">
                  Full Profile <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
              <Link href={`/cognition?systemId=${selected.id}`}>
                <Button type="button" size="sm">
                  Evaluate in Cognition Lab
                </Button>
              </Link>
            </div>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
