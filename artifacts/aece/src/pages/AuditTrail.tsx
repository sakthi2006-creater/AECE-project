import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { FileSearch, Lock, ShieldCheck } from "lucide-react";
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
} from "@/components/aece";
import { Button } from "@/components/ui/button";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import type { AuditEventRecord } from "@/lib/api/types";

type AuditCategory =
  | "ALL"
  | "auth"
  | "analysis"
  | "ai_system"
  | "governance"
  | "risk"
  | "fairness"
  | "simulation"
  | "experiment";

export function AuditTrail() {
  const auditQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "audit"] as const,
    queryFn: () => v1Api.listAuditEvents({ limit: 200 }),
  });

  const integrityQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "audit", "verify"] as const,
    queryFn: () => v1Api.verifyAuditIntegrity(),
  });

  const [category, setCategory] = useState<AuditCategory>("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AuditEventRecord | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rType = params.get("resourceType");
    const rId = params.get("resourceId");
    if (rId) setSearch(rId);
    else if (rType) setSearch(rType);
  }, []);

  const events = auditQuery.data?.events ?? [];

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (category !== "ALL") {
        const hay = `${ev.eventType} ${ev.resourceType}`.toLowerCase();
        if (category === "auth") {
          const isAuthEvent =
            ev.eventType === "OWNER_BOOTSTRAP" ||
            ev.eventType === "USER_REGISTERED" ||
            ev.eventType === "USER_LOGIN" ||
            ev.eventType === "USER_LOGOUT" ||
            ev.resourceType === "session" ||
            ev.resourceType === "user";
          if (!isAuthEvent) return false;
        } else if (category === "governance") {
          const isGovEvent =
            ev.eventType !== "OWNER_BOOTSTRAP" &&
            (hay.includes("overrid") ||
              hay.includes("review") ||
              hay.includes("weights") ||
              hay.includes("workspace"));
          if (!isGovEvent) return false;
        } else if (!hay.includes(category)) {
          return false;
        }
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        ev.actionSummary.toLowerCase().includes(q) ||
        ev.eventType.toLowerCase().includes(q) ||
        ev.resourceType.toLowerCase().includes(q) ||
        ev.resourceId.toLowerCase().includes(q)
      );
    });
  }, [events, category, search]);

  const columns: DataGridColumn<AuditEventRecord>[] = [
    {
      key: "id",
      header: "Ledger ID",
      render: (row) => <span className="font-mono text-xs text-teal-400">AUD-{row.id}</span>,
    },
    {
      key: "eventType",
      header: "Event Category",
      render: (row) => (
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-teal-500/10 border border-teal-500/30 text-teal-300">
          {row.eventType}
        </span>
      ),
    },
    {
      key: "actionSummary",
      header: "Action Summary",
      render: (row) => <span className="font-medium text-white">{row.actionSummary}</span>,
    },
    {
      key: "resource",
      header: "Target Resource",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {row.resourceType}:{row.resourceId}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Timestamp",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs text-slate-400">
          {format(new Date(row.createdAt), "MMM d, HH:mm:ss")}
        </span>
      ),
    },
  ];

  if (auditQuery.isLoading) {
    return <LoadingView label="Loading Immutable Audit Trail..." />;
  }

  if (auditQuery.error) {
    return (
      <ErrorView
        title="Unable to load audit events"
        error={auditQuery.error}
        onRetry={() => void auditQuery.refetch()}
      />
    );
  }

  const integrity = integrityQuery.data;

  return (
    <PageShell
      eyebrow="Append-Only Accountability Ledger"
      title="Audit Trail"
      accent="teal"
      description="Chronological, hash-chained SQLite accountability log covering authentication, AI systems, evaluations, risks, fairness, simulations, and governance overrides."
      badge={
        <VerdictPill
          status={
            integrityQuery.isError
              ? "UNAVAILABLE"
              : integrity && !integrity.valid
                ? "BLOCKED"
                : "OK"
          }
          label={
            integrityQuery.isError
              ? "Chain Check Unavailable"
              : integrity
                ? integrity.valid
                  ? `Hash Chain Verified (${integrity.chainedCount} chained)`
                  : `Integrity Mismatch #${integrity.brokenEventId ?? "?"}`
                : `${events.length} Immutable Events`
          }
        />
      }
      actions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void integrityQuery.refetch()}
        >
          <ShieldCheck className="w-3.5 h-3.5 mr-1.5 text-teal-400" />
          Verify Chain Integrity
        </Button>
      }
    >
      <TelemetryStrip
        items={[
          { label: "Total Events", value: events.length, sublabel: "Append-only SQLite ledger", icon: <FileSearch className="w-4 h-4 text-teal-400" />, tone: "info" },
          {
            label: "Hash Chain",
            value: integrityQuery.isError
              ? "Unavailable"
              : integrity
                ? integrity.valid
                  ? "Valid"
                  : "Tampered"
                : "Checking",
            sublabel: integrityQuery.isError
              ? "Restart backend for /audit/verify"
              : integrity
                ? `${integrity.chainedCount} SHA-256 linked`
                : "Verifying...",
            icon: <Lock className="w-4 h-4 text-emerald-400" />,
            tone: integrityQuery.isError
              ? "warning"
              : integrity && !integrity.valid
                ? "danger"
                : "success",
          },
          { label: "Filtered Events", value: filtered.length, sublabel: "Matching active filter" },
          { label: "Latest Event", value: events[0] ? format(new Date(events[0].createdAt), "HH:mm:ss") : "—", sublabel: events[0]?.eventType ?? "None" },
        ]}
      />

      <div className="aece-panel p-4 bg-card/80 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <FilterTabs
          value={category}
          onChange={setCategory}
          options={[
            { value: "ALL", label: "All Events", count: events.length },
            { value: "auth", label: "Auth" },
            { value: "analysis", label: "Analyses" },
            { value: "ai_system", label: "AI Systems" },
            { value: "risk", label: "Risks" },
            { value: "fairness", label: "Fairness" },
            { value: "simulation", label: "Simulations" },
            { value: "experiment", label: "Experiments" },
            { value: "governance", label: "Governance" },
          ]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search event type, ID, or resource..."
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
            icon={<FileSearch className="w-5 h-5" />}
            title="No matching audit events"
            description="Workspace actions are automatically recorded here."
          />
        }
      />

      <InspectorDrawer
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
        title={selected ? `Audit Event AUD-${selected.id}` : "Audit Event"}
        subtitle={
          selected ? `${selected.eventType} · ${format(new Date(selected.createdAt), "yyyy-MM-dd HH:mm:ss")}` : undefined
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
              <p className="aece-label text-teal-400">Action Summary</p>
              <p className="text-xs text-white">{selected.actionSummary}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Resource</p>
                <p className="font-mono text-white mt-1">
                  {selected.resourceType} #{selected.resourceId}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <p className="aece-label">Actor User ID</p>
                <p className="font-mono text-white mt-1">{selected.actorUserId ?? "System"}</p>
              </div>
            </div>
            {selected.eventHash && (
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-[11px] font-mono">
                <p className="aece-label text-emerald-400">SHA-256 Chain Proof</p>
                <p className="text-slate-400 break-all">prev: {selected.prevHash}</p>
                <p className="text-cyan-300 break-all">hash: {selected.eventHash}</p>
              </div>
            )}
            <div className="space-y-1.5">
              <p className="aece-label">Event Metadata</p>
              <pre className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono text-teal-200 overflow-x-auto">
                {JSON.stringify(selected.metadata, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </InspectorDrawer>
    </PageShell>
  );
}
