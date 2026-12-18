-- AECE 2.0 PostgreSQL Migration 0003: Risk & Fairness Persistence
-- Equivalent PostgreSQL structure for SQLite migration 0003_phase12_risk_fairness_persistence.sql.

CREATE TABLE IF NOT EXISTS "risk_items" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "ai_system_id" INTEGER REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" TEXT NOT NULL,
  "nist_function" TEXT DEFAULT 'MAP' NOT NULL,
  "likelihood" INTEGER NOT NULL,
  "impact" INTEGER NOT NULL,
  "inherent_score" INTEGER NOT NULL,
  "residual_likelihood" INTEGER NOT NULL,
  "residual_impact" INTEGER NOT NULL,
  "residual_score" INTEGER NOT NULL,
  "inherent_severity" TEXT NOT NULL,
  "residual_severity" TEXT NOT NULL,
  "owner_name" TEXT NOT NULL,
  "evidence_refs_json" TEXT DEFAULT '[]' NOT NULL,
  "mitigation_plan" TEXT NOT NULL,
  "status" TEXT DEFAULT 'OPEN' NOT NULL,
  "review_date" TEXT NOT NULL,
  "history_json" TEXT DEFAULT '[]' NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_risk_items_workspace" ON "risk_items" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_risk_items_status" ON "risk_items" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "fairness_evaluations" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "dataset_id" INTEGER REFERENCES "datasets"("id") ON DELETE SET NULL,
  "dataset_name" TEXT NOT NULL,
  "evaluation_name" TEXT NOT NULL,
  "protected_attribute" TEXT NOT NULL,
  "positive_outcome_label" TEXT NOT NULL,
  "reference_group" TEXT NOT NULL,
  "comparison_convention" TEXT NOT NULL,
  "total_rows" INTEGER NOT NULL,
  "evaluated_rows" INTEGER NOT NULL,
  "excluded_missing_group_rows" INTEGER DEFAULT 0 NOT NULL,
  "excluded_missing_outcome_rows" INTEGER DEFAULT 0 NOT NULL,
  "group_results_json" TEXT DEFAULT '[]' NOT NULL,
  "demographic_parity_difference" DOUBLE PRECISION,
  "disparate_impact_ratio" DOUBLE PRECISION,
  "has_small_sample_warning" BOOLEAN DEFAULT FALSE NOT NULL,
  "methodology_version" TEXT NOT NULL,
  "scope_limitations_json" TEXT DEFAULT '[]' NOT NULL,
  "evaluator_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "evaluator_name" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_fairness_evals_workspace" ON "fairness_evaluations" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_fairness_evals_created" ON "fairness_evaluations" ("created_at");
