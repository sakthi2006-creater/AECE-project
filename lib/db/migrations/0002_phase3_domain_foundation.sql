-- AECE 2.0 Phase 3.0 Domain Foundation Migration
-- Strictly additive: preserves all existing rows in decisions, feedback, and ethical_weights.

CREATE TABLE IF NOT EXISTS "users" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "email" text NOT NULL UNIQUE,
  "display_name" text NOT NULL,
  "password_hash" text NOT NULL,
  "is_active" integer DEFAULT 1 NOT NULL,
  "created_at" integer NOT NULL,
  "updated_at" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "description" text,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "user_id" integer NOT NULL,
  "role" text DEFAULT 'analyst' NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_workspace_members_ws_user"
  ON "workspace_members" ("workspace_id", "user_id");
CREATE INDEX IF NOT EXISTS "idx_workspace_members_user"
  ON "workspace_members" ("user_id");

CREATE TABLE IF NOT EXISTS "projects" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "domain" text DEFAULT 'general' NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_projects_workspace" ON "projects" ("workspace_id");

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "user_id" integer NOT NULL,
  "active_workspace_id" integer,
  "expires_at" integer NOT NULL,
  "created_at" integer NOT NULL,
  "last_seen_at" integer NOT NULL,
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  FOREIGN KEY ("active_workspace_id") REFERENCES "workspaces"("id")
);

CREATE INDEX IF NOT EXISTS "idx_sessions_user" ON "sessions" ("user_id");

CREATE TABLE IF NOT EXISTS "ai_systems" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "project_id" integer,
  "name" text NOT NULL,
  "purpose" text NOT NULL,
  "owner_name" text NOT NULL,
  "domain" text DEFAULT 'general' NOT NULL,
  "risk_tier" text DEFAULT 'MODERATE' NOT NULL,
  "deployment_status" text DEFAULT 'SANDBOX' NOT NULL,
  "lifecycle_status" text DEFAULT 'REVIEW' NOT NULL,
  "documentation_url" text,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  "updated_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_ai_systems_workspace" ON "ai_systems" ("workspace_id");

CREATE TABLE IF NOT EXISTS "models" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "ai_system_id" integer,
  "provider" text NOT NULL,
  "model_identifier" text NOT NULL,
  "version" text DEFAULT '1.0' NOT NULL,
  "is_local" integer DEFAULT 1 NOT NULL,
  "capabilities_json" text DEFAULT '[]' NOT NULL,
  "limitations" text,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("ai_system_id") REFERENCES "ai_systems"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_models_workspace" ON "models" ("workspace_id");

CREATE TABLE IF NOT EXISTS "datasets" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "project_id" integer,
  "name" text NOT NULL,
  "description" text,
  "source_type" text DEFAULT 'csv' NOT NULL,
  "row_count" integer DEFAULT 0 NOT NULL,
  "column_count" integer DEFAULT 0 NOT NULL,
  "schema_json" text DEFAULT '[]' NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_datasets_workspace" ON "datasets" ("workspace_id");

CREATE TABLE IF NOT EXISTS "analyses" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "project_id" integer,
  "ai_system_id" integer,
  "legacy_decision_id" integer,
  "mode" text DEFAULT 'human' NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "context" text,
  "decision_owner" text,
  "decision_type" text,
  "intended_outcomes" text,
  "benefits" text,
  "potential_harms" text,
  "safeguards" text,
  "additional_context" text,
  "status" text DEFAULT 'completed' NOT NULL,
  "verdict" text NOT NULL,
  "composite_score" real NOT NULL,
  "evaluation_method" text DEFAULT 'rule-based' NOT NULL,
  "assessment_version" text DEFAULT 'aece-2.0-rules-v1' NOT NULL,
  "confidence_level" text DEFAULT 'moderate' NOT NULL,
  "uncertainty_notes" text NOT NULL,
  "requires_human_review" integer DEFAULT 0 NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  FOREIGN KEY ("ai_system_id") REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  FOREIGN KEY ("legacy_decision_id") REFERENCES "decisions"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_analyses_workspace" ON "analyses" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_analyses_created" ON "analyses" ("created_at");

CREATE TABLE IF NOT EXISTS "analysis_runs" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "provider" text NOT NULL,
  "model_identifier" text,
  "evaluation_method" text NOT NULL,
  "duration_ms" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'completed' NOT NULL,
  "error_message" text,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_analysis_runs_analysis" ON "analysis_runs" ("analysis_id");

CREATE TABLE IF NOT EXISTS "stakeholders" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "name" text NOT NULL,
  "group_type" text DEFAULT 'affected' NOT NULL,
  "impact_summary" text NOT NULL,
  "vulnerability_note" text,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_stakeholders_analysis" ON "stakeholders" ("analysis_id");

CREATE TABLE IF NOT EXISTS "evidence" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "kind" text DEFAULT 'supporting' NOT NULL,
  "summary" text NOT NULL,
  "source_ref" text,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_evidence_analysis" ON "evidence" ("analysis_id");

CREATE TABLE IF NOT EXISTS "framework_scores" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "framework" text NOT NULL,
  "score" real NOT NULL,
  "weight_applied" real NOT NULL,
  "principles_json" text DEFAULT '[]' NOT NULL,
  "benefits_json" text DEFAULT '[]' NOT NULL,
  "harms_json" text DEFAULT '[]' NOT NULL,
  "concerns_json" text DEFAULT '[]' NOT NULL,
  "missing_evidence_json" text DEFAULT '[]' NOT NULL,
  "recommendations_json" text DEFAULT '[]' NOT NULL,
  "uncertainty_note" text NOT NULL,
  "rules_applied_json" text DEFAULT '[]' NOT NULL,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_framework_scores_analysis" ON "framework_scores" ("analysis_id");

CREATE TABLE IF NOT EXISTS "alternatives" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "title" text NOT NULL,
  "rationale" text NOT NULL,
  "tradeoffs" text,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_alternatives_analysis" ON "alternatives" ("analysis_id");

CREATE TABLE IF NOT EXISTS "recommendations" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "priority" text DEFAULT 'medium' NOT NULL,
  "action" text NOT NULL,
  "rationale" text NOT NULL,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_recommendations_analysis" ON "recommendations" ("analysis_id");

CREATE TABLE IF NOT EXISTS "audit_events" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer,
  "actor_user_id" integer,
  "event_type" text NOT NULL,
  "resource_type" text NOT NULL,
  "resource_id" text NOT NULL,
  "action_summary" text NOT NULL,
  "metadata_json" text DEFAULT '{}' NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL,
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_audit_events_workspace" ON "audit_events" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_audit_events_created" ON "audit_events" ("created_at");

CREATE TRIGGER IF NOT EXISTS "trg_audit_events_no_update"
BEFORE UPDATE ON "audit_events"
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only and cannot be updated');
END;

CREATE TRIGGER IF NOT EXISTS "trg_audit_events_no_delete"
BEFORE DELETE ON "audit_events"
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only and cannot be deleted');
END;
