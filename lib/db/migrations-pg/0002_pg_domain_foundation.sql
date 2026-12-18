-- AECE 2.0 PostgreSQL Migration 0002: Domain Foundation & Append-Only Audit Triggers
-- Equivalent PostgreSQL structure for SQLite migration 0002_phase3_domain_foundation.sql.

CREATE TABLE IF NOT EXISTS "users" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "display_name" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "is_active" BOOLEAN DEFAULT TRUE NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role" TEXT DEFAULT 'analyst' NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_workspace_members_ws_user"
  ON "workspace_members" ("workspace_id", "user_id");
CREATE INDEX IF NOT EXISTS "idx_workspace_members_user"
  ON "workspace_members" ("user_id");

CREATE TABLE IF NOT EXISTS "projects" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "domain" TEXT DEFAULT 'general' NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_projects_workspace" ON "projects" ("workspace_id");

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "token_hash" TEXT NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "active_workspace_id" INTEGER REFERENCES "workspaces"("id"),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "last_seen_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sessions_user" ON "sessions" ("user_id");

CREATE TABLE IF NOT EXISTS "ai_systems" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "project_id" INTEGER REFERENCES "projects"("id") ON DELETE SET NULL,
  "name" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "owner_name" TEXT NOT NULL,
  "domain" TEXT DEFAULT 'general' NOT NULL,
  "risk_tier" TEXT DEFAULT 'MODERATE' NOT NULL,
  "deployment_status" TEXT DEFAULT 'SANDBOX' NOT NULL,
  "lifecycle_status" TEXT DEFAULT 'REVIEW' NOT NULL,
  "documentation_url" TEXT,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_ai_systems_workspace" ON "ai_systems" ("workspace_id");

CREATE TABLE IF NOT EXISTS "models" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "ai_system_id" INTEGER REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  "provider" TEXT NOT NULL,
  "model_identifier" TEXT NOT NULL,
  "version" TEXT DEFAULT '1.0' NOT NULL,
  "is_local" BOOLEAN DEFAULT TRUE NOT NULL,
  "capabilities_json" TEXT DEFAULT '[]' NOT NULL,
  "limitations" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_models_workspace" ON "models" ("workspace_id");

CREATE TABLE IF NOT EXISTS "datasets" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "project_id" INTEGER REFERENCES "projects"("id") ON DELETE SET NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "source_type" TEXT DEFAULT 'csv' NOT NULL,
  "row_count" INTEGER DEFAULT 0 NOT NULL,
  "column_count" INTEGER DEFAULT 0 NOT NULL,
  "schema_json" TEXT DEFAULT '[]' NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_datasets_workspace" ON "datasets" ("workspace_id");

CREATE TABLE IF NOT EXISTS "analyses" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "project_id" INTEGER REFERENCES "projects"("id") ON DELETE SET NULL,
  "ai_system_id" INTEGER REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  "legacy_decision_id" INTEGER REFERENCES "decisions"("id") ON DELETE SET NULL,
  "mode" TEXT DEFAULT 'human' NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "context" TEXT,
  "decision_owner" TEXT,
  "decision_type" TEXT,
  "intended_outcomes" TEXT,
  "benefits" TEXT,
  "potential_harms" TEXT,
  "safeguards" TEXT,
  "additional_context" TEXT,
  "status" TEXT DEFAULT 'completed' NOT NULL,
  "verdict" TEXT NOT NULL,
  "composite_score" DOUBLE PRECISION NOT NULL,
  "evaluation_method" TEXT DEFAULT 'rule-based' NOT NULL,
  "assessment_version" TEXT DEFAULT 'aece-2.0-rules-v1' NOT NULL,
  "confidence_level" TEXT DEFAULT 'moderate' NOT NULL,
  "uncertainty_notes" TEXT NOT NULL,
  "requires_human_review" BOOLEAN DEFAULT FALSE NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_analyses_workspace" ON "analyses" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_analyses_created" ON "analyses" ("created_at");

CREATE TABLE IF NOT EXISTS "analysis_runs" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL,
  "model_identifier" TEXT,
  "evaluation_method" TEXT NOT NULL,
  "duration_ms" INTEGER DEFAULT 0 NOT NULL,
  "status" TEXT DEFAULT 'completed' NOT NULL,
  "error_message" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_analysis_runs_analysis" ON "analysis_runs" ("analysis_id");

CREATE TABLE IF NOT EXISTS "stakeholders" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "group_type" TEXT DEFAULT 'affected' NOT NULL,
  "impact_summary" TEXT NOT NULL,
  "vulnerability_note" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_stakeholders_analysis" ON "stakeholders" ("analysis_id");

CREATE TABLE IF NOT EXISTS "evidence" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "kind" TEXT DEFAULT 'supporting' NOT NULL,
  "summary" TEXT NOT NULL,
  "source_ref" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_evidence_analysis" ON "evidence" ("analysis_id");

CREATE TABLE IF NOT EXISTS "framework_scores" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "framework" TEXT NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "weight_applied" DOUBLE PRECISION NOT NULL,
  "principles_json" TEXT DEFAULT '[]' NOT NULL,
  "benefits_json" TEXT DEFAULT '[]' NOT NULL,
  "harms_json" TEXT DEFAULT '[]' NOT NULL,
  "concerns_json" TEXT DEFAULT '[]' NOT NULL,
  "missing_evidence_json" TEXT DEFAULT '[]' NOT NULL,
  "recommendations_json" TEXT DEFAULT '[]' NOT NULL,
  "uncertainty_note" TEXT NOT NULL,
  "rules_applied_json" TEXT DEFAULT '[]' NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_framework_scores_analysis" ON "framework_scores" ("analysis_id");

CREATE TABLE IF NOT EXISTS "alternatives" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "rationale" TEXT NOT NULL,
  "tradeoffs" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_alternatives_analysis" ON "alternatives" ("analysis_id");

CREATE TABLE IF NOT EXISTS "recommendations" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "priority" TEXT DEFAULT 'medium' NOT NULL,
  "action" TEXT NOT NULL,
  "rationale" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recommendations_analysis" ON "recommendations" ("analysis_id");

CREATE TABLE IF NOT EXISTS "audit_events" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER REFERENCES "workspaces"("id") ON DELETE SET NULL,
  "actor_user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL,
  "event_type" TEXT NOT NULL,
  "resource_type" TEXT NOT NULL,
  "resource_id" TEXT NOT NULL,
  "action_summary" TEXT NOT NULL,
  "metadata_json" TEXT DEFAULT '{}' NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_audit_events_workspace" ON "audit_events" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_audit_events_created" ON "audit_events" ("created_at");

CREATE OR REPLACE FUNCTION "aece_prevent_audit_mutation"()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only and cannot be %', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "trg_audit_events_no_update" ON "audit_events";
CREATE TRIGGER "trg_audit_events_no_update"
BEFORE UPDATE ON "audit_events"
FOR EACH ROW EXECUTE FUNCTION "aece_prevent_audit_mutation"();

DROP TRIGGER IF EXISTS "trg_audit_events_no_delete" ON "audit_events";
CREATE TRIGGER "trg_audit_events_no_delete"
BEFORE DELETE ON "audit_events"
FOR EACH ROW EXECUTE FUNCTION "aece_prevent_audit_mutation"();
