import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { DatabaseConnection } from "./index.js";
import { runAdditiveMigrations } from "./migrator.js";

export interface TableImportSpec {
  table: string;
  columns: string[];
  booleanColumns?: string[];
  timestampColumns?: string[];
  hasSerialId?: boolean;
}

export const SQLITE_IMPORT_ORDER: TableImportSpec[] = [
  {
    table: "users",
    columns: ["id", "email", "display_name", "password_hash", "is_active", "created_at", "updated_at"],
    booleanColumns: ["is_active"],
    timestampColumns: ["created_at", "updated_at"],
    hasSerialId: true,
  },
  {
    table: "workspaces",
    columns: ["id", "slug", "name", "description", "created_by_user_id", "created_at"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "workspace_members",
    columns: ["id", "workspace_id", "user_id", "role", "created_at"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "projects",
    columns: ["id", "workspace_id", "name", "description", "domain", "created_by_user_id", "created_at"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "sessions",
    columns: ["id", "token_hash", "user_id", "active_workspace_id", "expires_at", "created_at", "last_seen_at"],
    timestampColumns: ["expires_at", "created_at", "last_seen_at"],
    hasSerialId: true,
  },
  {
    table: "ai_systems",
    columns: [
      "id", "workspace_id", "project_id", "name", "purpose", "owner_name", "domain",
      "risk_tier", "deployment_status", "lifecycle_status", "documentation_url",
      "created_by_user_id", "created_at", "updated_at",
    ],
    timestampColumns: ["created_at", "updated_at"],
    hasSerialId: true,
  },
  {
    table: "models",
    columns: [
      "id", "workspace_id", "ai_system_id", "provider", "model_identifier",
      "version", "is_local", "capabilities_json", "limitations", "created_at",
    ],
    booleanColumns: ["is_local"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "datasets",
    columns: [
      "id", "workspace_id", "project_id", "name", "description", "source_type",
      "row_count", "column_count", "schema_json", "created_by_user_id", "created_at",
    ],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "decisions",
    columns: [
      "id", "workspace_id", "scenario", "ethical_score", "decision", "explanation",
      "alternatives", "framework_scores", "is_overridden", "override_decision",
      "override_reason", "timestamp",
    ],
    booleanColumns: ["is_overridden"],
    timestampColumns: ["timestamp"],
    hasSerialId: true,
  },
  {
    table: "feedback",
    columns: ["id", "decision_id", "workspace_id", "actor_user_id", "user_feedback", "comment", "timestamp"],
    timestampColumns: ["timestamp"],
    hasSerialId: true,
  },
  {
    table: "ethical_weights",
    columns: [
      "id", "workspace_id", "updated_by_user_id", "utilitarian",
      "deontological", "virtue", "care", "context", "updated_at",
    ],
    timestampColumns: ["updated_at"],
    hasSerialId: true,
  },
  {
    table: "analyses",
    columns: [
      "id", "workspace_id", "project_id", "ai_system_id", "legacy_decision_id", "mode",
      "title", "description", "context", "decision_owner", "decision_type",
      "intended_outcomes", "benefits", "potential_harms", "safeguards", "additional_context",
      "status", "verdict", "composite_score", "evaluation_method", "assessment_version",
      "confidence_level", "uncertainty_notes", "requires_human_review",
      "critical_alerts_json", "unresolved_conflicts_json", "conflict_spread",
      "scoring_method_note", "optional_local_ai_note", "review_status", "reviewed_verdict",
      "review_reason", "reviewed_by_user_id", "reviewed_at", "created_by_user_id", "created_at",
    ],
    booleanColumns: ["requires_human_review"],
    timestampColumns: ["reviewed_at", "created_at"],
    hasSerialId: true,
  },
  {
    table: "analysis_runs",
    columns: [
      "id", "analysis_id", "provider", "model_identifier", "evaluation_method",
      "duration_ms", "status", "error_message", "created_at",
    ],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "stakeholders",
    columns: ["id", "analysis_id", "name", "group_type", "impact_summary", "vulnerability_note"],
    hasSerialId: true,
  },
  {
    table: "evidence",
    columns: ["id", "analysis_id", "kind", "summary", "source_ref"],
    hasSerialId: true,
  },
  {
    table: "framework_scores",
    columns: [
      "id", "analysis_id", "framework", "outcome", "score", "weight_applied", "reasoning",
      "principles_json", "supporting_evidence_json", "contradicting_evidence_json",
      "assumptions_json", "stakeholder_impacts_json", "benefits_json", "harms_json",
      "concerns_json", "missing_evidence_json", "recommendations_json",
      "uncertainty_note", "rules_applied_json",
    ],
    hasSerialId: true,
  },
  {
    table: "alternatives",
    columns: ["id", "analysis_id", "title", "rationale", "tradeoffs"],
    hasSerialId: true,
  },
  {
    table: "recommendations",
    columns: ["id", "analysis_id", "priority", "action", "rationale"],
    hasSerialId: true,
  },
  {
    table: "analysis_reviews",
    columns: [
      "id", "analysis_id", "workspace_id", "reviewer_user_id", "reviewer_name",
      "stance", "verdict", "reason", "created_at",
    ],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "risk_items",
    columns: [
      "id", "workspace_id", "ai_system_id", "title", "description", "category",
      "nist_function", "likelihood", "impact", "inherent_score", "residual_likelihood",
      "residual_impact", "residual_score", "inherent_severity", "residual_severity",
      "owner_name", "evidence_refs_json", "mitigation_plan", "status", "review_date",
      "history_json", "created_by_user_id", "created_at", "updated_at",
    ],
    timestampColumns: ["created_at", "updated_at"],
    hasSerialId: true,
  },
  {
    table: "fairness_evaluations",
    columns: [
      "id", "workspace_id", "dataset_id", "dataset_name", "evaluation_name",
      "protected_attribute", "positive_outcome_label", "reference_group",
      "comparison_convention", "total_rows", "evaluated_rows",
      "excluded_missing_group_rows", "excluded_missing_outcome_rows",
      "excluded_invalid_outcome_rows", "group_results_json", "intersectional_json",
      "demographic_parity_difference", "disparate_impact_ratio",
      "has_small_sample_warning", "methodology_version", "scope_limitations_json",
      "evaluator_user_id", "evaluator_name", "created_at",
    ],
    booleanColumns: ["has_small_sample_warning"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "simulation_scenarios",
    columns: [
      "id", "workspace_id", "ai_system_id", "name", "description", "decision_context",
      "stakeholders_json", "evidence_json", "selected_frameworks_json", "assumptions_json",
      "perspectives_json", "variations_json", "execution_config_json",
      "created_by_user_id", "created_at", "updated_at",
    ],
    timestampColumns: ["created_at", "updated_at"],
    hasSerialId: true,
  },
  {
    table: "simulation_runs",
    columns: [
      "id", "workspace_id", "scenario_id", "engine_version", "status",
      "input_snapshot_json", "initiated_by_user_id", "started_at", "completed_at",
    ],
    timestampColumns: ["started_at", "completed_at"],
    hasSerialId: true,
  },
  {
    table: "simulation_results",
    columns: [
      "id", "run_id", "workspace_id", "variant_key", "variant_label", "verdict",
      "composite_score", "conflict_spread", "framework_results_json", "perspectives_json",
      "outcome_diff_json", "warnings_json", "limitations_json", "created_at",
    ],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "simulation_run_events",
    columns: ["id", "run_id", "workspace_id", "step_order", "stage_name", "status", "detail", "created_at"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "research_experiments",
    columns: [
      "id", "workspace_id", "project_id", "name", "research_question", "hypothesis",
      "baseline_scenario_json", "selected_frameworks_json", "controlled_variables_json",
      "variations_json", "evaluation_config_json", "expected_observations",
      "methodology_notes", "created_by_user_id", "created_at", "updated_at",
    ],
    timestampColumns: ["created_at", "updated_at"],
    hasSerialId: true,
  },
  {
    table: "experiment_runs",
    columns: [
      "id", "workspace_id", "experiment_id", "engine_version", "methodology_version",
      "status", "input_snapshot_json", "repeatability_hash", "summary_json",
      "initiated_by_user_id", "started_at", "completed_at",
    ],
    timestampColumns: ["started_at", "completed_at"],
    hasSerialId: true,
  },
  {
    table: "experiment_cases",
    columns: ["id", "run_id", "workspace_id", "case_key", "case_kind", "case_label", "input_json", "weights_json", "created_at"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "experiment_results",
    columns: [
      "id", "run_id", "case_id", "workspace_id", "verdict", "composite_score",
      "conflict_spread", "evidence_coverage_pct", "confidence_level", "requires_human_review",
      "framework_outcomes_json", "missing_evidence_json", "uncertainty_note",
      "baseline_delta_json", "created_at",
    ],
    booleanColumns: ["requires_human_review"],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
  {
    table: "audit_events",
    columns: [
      "id", "workspace_id", "actor_user_id", "event_type", "resource_type",
      "resource_id", "action_summary", "metadata_json", "prev_hash", "event_hash", "created_at",
    ],
    timestampColumns: ["created_at"],
    hasSerialId: true,
  },
];

export interface TableImportReport {
  table: string;
  sourceRows: number;
  importedRows: number;
  targetRowsAfter: number;
  matched: boolean;
}

export interface AuditChainScopeReport {
  workspaceId: number | null;
  valid: boolean;
  chainedCount: number;
  legacyUnchainedCount: number;
  brokenEventId: number | null;
}

export interface SqliteImportReport {
  dryRun: boolean;
  sourcePath: string;
  targetLabel: string;
  migrationsApplied: string[];
  tables: TableImportReport[];
  totalSourceRows: number;
  totalImportedRows: number;
  auditIntegrityVerified: boolean;
  auditChains: AuditChainScopeReport[];
}

function toTimestamp(raw: unknown): Date | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === "number") {
    return raw >= 1_000_000_000_000 ? new Date(raw) : new Date(raw * 1000);
  }
  if (typeof raw === "string") {
    const asNum = Number(raw);
    if (Number.isFinite(asNum)) {
      return asNum >= 1_000_000_000_000 ? new Date(asNum) : new Date(asNum * 1000);
    }
    return new Date(raw);
  }
  return new Date();
}

function computeAuditHash(payload: {
  prevHash: string;
  workspaceId: number | null;
  actorUserId: number | null;
  eventType: string;
  resourceType: string;
  resourceId: string;
  actionSummary: string;
  metadataJson: string;
  createdAtMs: number;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        payload.prevHash,
        payload.workspaceId,
        payload.actorUserId,
        payload.eventType,
        payload.resourceType,
        payload.resourceId,
        payload.actionSummary,
        payload.metadataJson,
        payload.createdAtMs,
      ]),
    )
    .digest("hex");
}

export async function importSqliteToPostgres(params: {
  sqlitePath: string;
  target: Pick<DatabaseConnection, "executor" | "targetLabel">;
  confirmWrite?: boolean;
}): Promise<SqliteImportReport> {
  const sourcePath = params.sqlitePath?.trim();
  if (!sourcePath) {
    throw new Error("Explicit --source SQLite database path is required.");
  }
  const resolvedSource = path.resolve(sourcePath);
  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Source SQLite database does not exist: ${resolvedSource}`);
  }

  const dryRun = params.confirmWrite !== true;
  const sqlite = new Database(resolvedSource, { readonly: true, fileMustExist: true });

  try {
    const migResult = await runAdditiveMigrations(params.target);

    const existingTables = new Set(
      (
        sqlite
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as Array<{ name: string }>
      ).map((r) => r.name),
    );

    // Abort immediately if target PostgreSQL already contains any records
    for (const spec of SQLITE_IMPORT_ORDER) {
      const countRows = await params.target.executor.query<{ count: number | string }>(
        `SELECT COUNT(*)::int AS count FROM "${spec.table}"`,
      );
      const targetCount = Number(countRows[0]?.count ?? 0);
      if (targetCount > 0) {
        throw new Error(
          `Target PostgreSQL table "${spec.table}" is non-empty (${targetCount} row(s)). Aborting import to protect existing data.`,
        );
      }
    }

    const sourceData = new Map<string, { cols: string[]; rows: Record<string, unknown>[] }>();
    for (const spec of SQLITE_IMPORT_ORDER) {
      if (!existingTables.has(spec.table)) {
        sourceData.set(spec.table, { cols: [], rows: [] });
        continue;
      }
      const pragmaCols = (
        sqlite.prepare(`PRAGMA table_info("${spec.table}")`).all() as Array<{ name: string }>
      ).map((c) => c.name);
      const activeCols = spec.columns.filter((c) => pragmaCols.includes(c));
      const rows =
        activeCols.length > 0
          ? (sqlite
              .prepare(
                `SELECT ${activeCols.map((c) => `"${c}"`).join(", ")} FROM "${spec.table}" ORDER BY "id" ASC`,
              )
              .all() as Record<string, unknown>[])
          : [];
      sourceData.set(spec.table, { cols: activeCols, rows });
    }

    const tablesReport: TableImportReport[] = [];

    if (!dryRun) {
      await params.target.executor.executeInTransaction(async (_execScript, runQuery) => {
        for (const spec of SQLITE_IMPORT_ORDER) {
          const entry = sourceData.get(spec.table)!;
          const boolSet = new Set(spec.booleanColumns ?? []);
          const tsSet = new Set(spec.timestampColumns ?? []);

          for (const row of entry.rows) {
            const values = entry.cols.map((col) => {
              const raw = row[col];
              if (boolSet.has(col)) return Boolean(raw);
              if (tsSet.has(col)) return toTimestamp(raw);
              return raw ?? null;
            });
            const placeholders = entry.cols.map((_, idx) => `$${idx + 1}`).join(", ");
            const colList = entry.cols.map((c) => `"${c}"`).join(", ");
            await runQuery(
              `INSERT INTO "${spec.table}" (${colList}) VALUES (${placeholders})`,
              values,
            );
          }

          if (spec.hasSerialId) {
            await runQuery(
              `SELECT setval(
                pg_get_serial_sequence($1, 'id'),
                COALESCE((SELECT MAX("id") FROM "${spec.table}"), 1),
                (SELECT COUNT(*) > 0 FROM "${spec.table}")
              )`,
              [`"${spec.table}"`],
            );
          }
        }
      });
    }

    for (const spec of SQLITE_IMPORT_ORDER) {
      const sourceCount = sourceData.get(spec.table)?.rows.length ?? 0;
      const targetRows = dryRun
        ? 0
        : Number(
            (
              await params.target.executor.query<{ count: number | string }>(
                `SELECT COUNT(*)::int AS count FROM "${spec.table}"`,
              )
            )[0]?.count ?? 0,
          );
      tablesReport.push({
        table: spec.table,
        sourceRows: sourceCount,
        importedRows: dryRun ? 0 : sourceCount,
        targetRowsAfter: targetRows,
        matched: dryRun ? true : sourceCount === targetRows,
      });
    }

    const auditChains: AuditChainScopeReport[] = [];
    if (!dryRun) {
      const auditRows = await params.target.executor.query<{
        id: number;
        workspace_id: number | null;
        actor_user_id: number | null;
        event_type: string;
        resource_type: string;
        resource_id: string;
        action_summary: string;
        metadata_json: string;
        prev_hash: string | null;
        event_hash: string | null;
        created_at: Date | string;
      }>(
        'SELECT "id", "workspace_id", "actor_user_id", "event_type", "resource_type", "resource_id", "action_summary", "metadata_json", "prev_hash", "event_hash", "created_at" FROM "audit_events" ORDER BY "id" ASC',
      );

      const byWs = new Map<number | null, typeof auditRows>();
      for (const r of auditRows) {
        const key = r.workspace_id ?? null;
        const arr = byWs.get(key) ?? [];
        arr.push(r);
        byWs.set(key, arr);
      }

      for (const [wsId, wsRows] of byWs.entries()) {
        let expectedPrev = "GENESIS";
        let chainedCount = 0;
        let legacyUnchainedCount = 0;
        let brokenEventId: number | null = null;

        for (const r of wsRows) {
          if (!r.event_hash) {
            legacyUnchainedCount += 1;
            continue;
          }
          chainedCount += 1;
          if (r.prev_hash !== expectedPrev) {
            brokenEventId = r.id;
            break;
          }
          const ts = r.created_at instanceof Date ? r.created_at : new Date(r.created_at);
          const createdAtMs = Math.floor(ts.getTime() / 1000) * 1000;
          const digest = computeAuditHash({
            prevHash: r.prev_hash,
            workspaceId: r.workspace_id ?? null,
            actorUserId: r.actor_user_id ?? null,
            eventType: r.event_type,
            resourceType: r.resource_type,
            resourceId: r.resource_id,
            actionSummary: r.action_summary,
            metadataJson: r.metadata_json,
            createdAtMs,
          });
          if (digest !== r.event_hash) {
            brokenEventId = r.id;
            break;
          }
          expectedPrev = r.event_hash;
        }

        auditChains.push({
          workspaceId: wsId,
          valid: brokenEventId === null,
          chainedCount,
          legacyUnchainedCount,
          brokenEventId,
        });
      }
    }

    const totalSourceRows = tablesReport.reduce((sum, t) => sum + t.sourceRows, 0);
    const totalImportedRows = tablesReport.reduce((sum, t) => sum + t.importedRows, 0);

    return {
      dryRun,
      sourcePath: resolvedSource,
      targetLabel: params.target.targetLabel,
      migrationsApplied: migResult.applied,
      tables: tablesReport,
      totalSourceRows,
      totalImportedRows,
      auditIntegrityVerified: dryRun ? false : auditChains.every((c) => c.valid),
      auditChains,
    };
  } finally {
    sqlite.close();
  }
}
