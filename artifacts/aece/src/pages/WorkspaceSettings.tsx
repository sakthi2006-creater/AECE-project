import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useTheme } from "next-themes";
import {
  Building2,
  Cpu,
  Database,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import {
  DataGrid,
  EmptyView,
  ErrorView,
  Field,
  LoadingView,
  PageShell,
  SectionTitle,
  TelemetryStrip,
  VerdictPill,
  type DataGridColumn,
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { v1Api } from "@/lib/api/client";
import { getApiConfig } from "@/lib/api/config";
import { useV1Readiness, useV1SystemStatus, v1QueryKeys } from "@/lib/api/hooks";
import type { WorkspaceMemberRecord, WorkspaceRole } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";

const ROLE_CAPABILITIES: Record<string, string> = {
  owner: "Full workspace control, member governance, overrides, and configuration",
  administrator: "Manage systems, overrides, analyses, and workspace members",
  analyst: "Run ethical analyses, fairness evaluations, and risk assessments",
  reviewer: "Inspect assessments, audit trails, and submit governance reviews",
  viewer: "Read-only access to workspace dashboards, reports, and history",
};

export function WorkspaceSettings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const { user, workspaces, activeWorkspaceId, switchWorkspace, refreshAuth, logout } = useAuth();
  const statusQuery = useV1SystemStatus();
  const readinessQuery = useV1Readiness();
  const apiConfig = getApiConfig();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const canManageWorkspace =
    activeWs?.role === "owner" || activeWs?.role === "administrator";
  const isOwner = activeWs?.role === "owner";

  const membersQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "workspace-members", activeWorkspaceId] as const,
    queryFn: () => v1Api.listWorkspaceMembers(activeWorkspaceId!),
    enabled: Boolean(activeWorkspaceId),
  });

  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [newWsName, setNewWsName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<WorkspaceRole>("analyst");

  useEffect(() => {
    if (activeWs) {
      setWsName(activeWs.name);
      setWsDesc(activeWs.description ?? "");
    }
  }, [activeWs?.id, activeWs?.name, activeWs?.description]);

  const updateWsMutation = useMutation({
    mutationFn: (body: { name: string; description: string | null }) =>
      v1Api.updateWorkspace(activeWs!.id, body),
  });

  const createWsMutation = useMutation({
    mutationFn: (body: { name: string }) => v1Api.createWorkspace(body),
  });

  const addMemberMutation = useMutation({
    mutationFn: (body: { email: string; role: WorkspaceRole }) =>
      v1Api.addWorkspaceMember(activeWs!.id, body),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: number) => v1Api.removeWorkspaceMember(activeWs!.id, memberId),
  });

  const handleSaveWorkspaceProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || wsName.trim().length < 2) return;
    try {
      await updateWsMutation.mutateAsync({
        name: wsName.trim(),
        description: wsDesc.trim() || null,
      });
      await refreshAuth();
      toast({ title: "Workspace profile updated & audited" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to update workspace",
        description: err instanceof Error ? err.message : "Permission or validation error.",
      });
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newWsName.trim().length < 2) return;
    try {
      const created = await createWsMutation.mutateAsync({ name: newWsName.trim() });
      setNewWsName("");
      await switchWorkspace(created.id);
      await refreshAuth();
      toast({ title: `Created and switched to "${created.name}"` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to create workspace",
        description: err instanceof Error ? err.message : "Unable to create workspace.",
      });
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || !memberEmail.trim()) return;
    try {
      await addMemberMutation.mutateAsync({
        email: memberEmail.trim(),
        role: memberRole,
      });
      setMemberEmail("");
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      toast({ title: "Workspace membership saved & audited" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Membership update failed",
        description: err instanceof Error ? err.message : "User not found or insufficient role.",
      });
    }
  };

  const handleRemoveMember = async (member: WorkspaceMemberRecord) => {
    if (!activeWs) return;
    try {
      await removeMemberMutation.mutateAsync(member.id);
      await queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
      toast({ title: `Removed ${member.email} from workspace` });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Cannot remove member",
        description: err instanceof Error ? err.message : "Protected or permission denied.",
      });
    }
  };

  if (statusQuery.isLoading) {
    return <LoadingView label="Loading workspace configuration..." />;
  }

  if (statusQuery.error) {
    return (
      <ErrorView
        title="Unable to inspect backend settings"
        error={statusQuery.error}
        onRetry={() => void statusQuery.refetch()}
      />
    );
  }

  const status = statusQuery.data;
  const readiness = readinessQuery.data;
  const members = membersQuery.data?.members ?? [];

  const memberColumns: DataGridColumn<WorkspaceMemberRecord>[] = [
    {
      key: "displayName",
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
        <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
          {row.role}
        </span>
      ),
    },
    {
      key: "capabilities",
      header: "Permissions",
      render: (row) => (
        <span className="text-xs text-slate-400">
          {ROLE_CAPABILITIES[row.role] ?? "Workspace member"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Joined",
      align: "right",
      render: (row) => (
        <span className="text-xs font-mono text-slate-400">
          {format(new Date(row.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
    ...(canManageWorkspace
      ? [
          {
            key: "actions",
            header: "Actions",
            align: "right" as const,
            render: (row: WorkspaceMemberRecord) => (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={row.role === "owner" && !isOwner}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleRemoveMember(row);
                }}
                aria-label={`Remove ${row.email}`}
                className="text-slate-400 hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <PageShell
      eyebrow="Workspace Configuration & Local-First Diagnostics"
      title="Workspace Settings"
      accent="cyan"
      description="Authenticated workspace profile, RBAC member management, local Ollama status, SQLite health, and appearance controls."
      badge={
        <VerdictPill
          status={status?.status === "online" ? "OK" : "DEGRADED"}
          label={status?.status === "online" ? "Workspace Healthy" : "Degraded"}
        />
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.dispatchEvent(new CustomEvent("aece:open-onboarding"))}
          >
            Reopen Orientation
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void statusQuery.refetch();
              void readinessQuery.refetch();
              void membersQuery.refetch();
            }}
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void logout()}>
            <LogOut className="w-3.5 h-3.5 mr-1.5" />
            Sign Out
          </Button>
        </div>
      }
    >
      <TelemetryStrip
        items={[
          { label: "Active Role", value: activeWs ? activeWs.role.toUpperCase() : "—", sublabel: activeWs ? activeWs.name : "No workspace", icon: <ShieldCheck className="w-4 h-4 text-cyan-400" />, tone: "info" },
          { label: "Members", value: members.length, sublabel: "Authenticated RBAC roster", icon: <Users className="w-4 h-4 text-indigo-400" /> },
          { label: "Readiness", value: readiness ? readiness.status.toUpperCase() : "CHECK", sublabel: status?.aiProvider.available ? "Ollama online" : "Deterministic fallback", icon: <Cpu className="w-4 h-4 text-emerald-400" />, tone: status?.aiProvider.available ? "success" : "warning" },
          { label: "SQLite Integrity", value: status?.database.integrityOk ? "Verified" : "Check", sublabel: `${status?.database.tables.decisions ?? 0} decisions stored`, icon: <Database className="w-4 h-4 text-emerald-400" />, tone: status?.database.integrityOk ? "success" : "danger" },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
          <SectionTitle title="Account & Workspace Profile" />
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-slate-400">
                <UserCheck className="w-4 h-4 text-cyan-400" /> Signed-In Account
              </span>
              <span className="font-medium text-white">
                {user ? `${user.displayName} (${user.email})` : "Not authenticated"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-slate-400">
                <Building2 className="w-4 h-4 text-blue-400" /> Active Workspace
              </span>
              <span className="font-medium text-white">
                {activeWs ? `${activeWs.name} (/${activeWs.slug})` : "None"}
              </span>
            </div>
          </div>

          {canManageWorkspace && activeWs && (
            <form onSubmit={(e) => void handleSaveWorkspaceProfile(e)} className="space-y-3 pt-2 border-t border-white/10">
              <Field label="Workspace Display Name" htmlFor="ws-edit-name" required>
                <input
                  id="ws-edit-name"
                  type="text"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  className="aece-input"
                />
              </Field>
              <Field label="Workspace Description" htmlFor="ws-edit-desc">
                <input
                  id="ws-edit-desc"
                  type="text"
                  value={wsDesc}
                  onChange={(e) => setWsDesc(e.target.value)}
                  placeholder="Optional scope or institutional charter..."
                  className="aece-input"
                />
              </Field>
              <Button type="submit" size="sm" disabled={updateWsMutation.isPending}>
                <Save className="w-3.5 h-3.5 mr-1.5" />
                {updateWsMutation.isPending ? "Saving..." : "Update Workspace Profile"}
              </Button>
            </form>
          )}
        </section>

        <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
          <SectionTitle
            title="Create Workspace & Appearance"
            description="Create a new isolated research workspace or switch UI theme."
          />
          <form onSubmit={(e) => void handleCreateWorkspace(e)} className="flex gap-2">
            <input
              type="text"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="New isolated workspace name..."
              className="aece-input flex-1"
            />
            <Button type="submit" size="sm" disabled={createWsMutation.isPending || newWsName.trim().length < 2}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Create
            </Button>
          </form>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <p className="aece-label">Appearance</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant={theme === "dark" ? "default" : "outline"} onClick={() => setTheme("dark")}>
                <Moon className="w-3.5 h-3.5 mr-1.5" /> Dark Research
              </Button>
              <Button type="button" size="sm" variant={theme === "light" ? "default" : "outline"} onClick={() => setTheme("light")}>
                <Sun className="w-3.5 h-3.5 mr-1.5" /> Light
              </Button>
              <Button type="button" size="sm" variant={theme === "system" ? "default" : "outline"} onClick={() => setTheme("system")}>
                System
              </Button>
            </div>
          </div>
        </section>

        <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
          <SectionTitle title="Local-First AI Provider (Ollama)" />
          {status && (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                <span className="text-slate-400">Configured Provider</span>
                <span className="font-mono text-white">{status.aiProvider.provider} ({status.aiProvider.locality})</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                <span className="text-slate-400">Endpoint</span>
                <span className="font-mono text-cyan-300">{status.aiProvider.endpoint ?? "None"}</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                <span className="text-slate-400">Status</span>
                <VerdictPill status={status.aiProvider.available ? "OK" : "UNAVAILABLE"} label={status.aiProvider.state} />
              </div>
              <p className="text-slate-400 pt-1">{status.aiProvider.reason}</p>
            </div>
          )}
        </section>

        <section className="aece-panel p-5 space-y-4 bg-card/85 backdrop-blur-xl">
          <SectionTitle title="Storage, Database & API Configuration" />
          <div className="space-y-2 text-xs">
            <div className="flex justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-cyan-400" /> Versioned API Base
              </span>
              <span className="font-mono text-white">{apiConfig.apiBaseUrl}</span>
            </div>
            {status && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-center">
                  <p className="text-[10px] uppercase text-slate-400">Decisions</p>
                  <p className="font-mono font-bold text-cyan-300 mt-0.5">{status.database.tables.decisions}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-center">
                  <p className="text-[10px] uppercase text-slate-400">Feedback</p>
                  <p className="font-mono font-bold text-cyan-300 mt-0.5">{status.database.tables.feedback}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-center">
                  <p className="text-[10px] uppercase text-slate-400">Weights</p>
                  <p className="font-mono font-bold text-cyan-300 mt-0.5">{status.database.tables.ethical_weights}</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <SectionTitle
          title="Workspace Roles & Members"
          description="Assign or update RBAC roles for registered AECE users."
        />
        {canManageWorkspace && (
          <form onSubmit={(e) => void handleAddMember(e)} className="aece-panel p-4 bg-card/80 flex flex-wrap sm:flex-nowrap gap-3 items-end">
            <Field label="Registered User Email" htmlFor="ws-member-email" className="flex-1 min-w-[200px]">
              <input
                id="ws-member-email"
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="colleague@aece.local"
                className="aece-input"
              />
            </Field>
            <Field label="Workspace Role" htmlFor="ws-member-role" className="w-44">
              <select
                id="ws-member-role"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as WorkspaceRole)}
                className="aece-input"
              >
                <option value="analyst">analyst</option>
                <option value="reviewer">reviewer</option>
                <option value="viewer">viewer</option>
                <option value="administrator">administrator</option>
                {isOwner && <option value="owner">owner</option>}
              </select>
            </Field>
            <Button type="submit" size="sm" disabled={addMemberMutation.isPending}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              {addMemberMutation.isPending ? "Saving..." : "Assign Role"}
            </Button>
          </form>
        )}
        {membersQuery.error ? (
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
            isLoading={membersQuery.isLoading}
            emptyState={
              <EmptyView
                icon={<Users className="w-5 h-5" />}
                title="No workspace members returned"
                description="Ensure you have an active workspace selected."
              />
            }
          />
        )}
      </section>
    </PageShell>
  );
}
