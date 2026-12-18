-- AECE 2.0 Phase 12 Persistence Migration
-- Strictly additive: creates workspace-scoped risk_items and fairness_evaluations tables.

CREATE TABLE IF NOT EXISTS "risk_items" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "ai_system_id" integer,
  "title" text NOT NULL,
  "description" text,
  "category" text NOT NULL,
  "nist_function" text DEFAULT 'MAP' NOT NULL,
  "likelihood" integer NOT NULL,
  "impact" integer NOT NULL,
  "inherent_score" integer NOT NULL,
  "residual_likelihood" integer NOT NULL,
  "residual_impact" integer NOT NULL,
  "residual_score" integer NOT NULL,
  "inherent_severity" text NOT NULL,
  "residual_severity" text NOT NULL,
  "owner_name" text NOT NULL,
  "evidence_refs_json" text DEFAULT '[]' NOT NULL,
  "mitigation_plan" text NOT NULL,
  "status" text DEFAULT 'OPEN' NOT NULL,
  "review_date" text NOT NULL,
  "history_json" text DEFAULT '[]' NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  "updated_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("ai_system_id") REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_risk_items_workspace" ON "risk_items" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_risk_items_status" ON "risk_items" ("workspace_id", "status");

CREATE TABLE IF NOT EXISTS "fairness_evaluations" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "dataset_id" integer,
  "dataset_name" text NOT NULL,
  "evaluation_name" text NOT NULL,
  "protected_attribute" text NOT NULL,
  "positive_outcome_label" text NOT NULL,
  "reference_group" text NOT NULL,
  "comparison_convention" text NOT NULL,
  "total_rows" integer NOT NULL,
  "evaluated_rows" integer NOT NULL,
  "excluded_missing_group_rows" integer DEFAULT 0 NOT NULL,
  "excluded_missing_outcome_rows" integer DEFAULT 0 NOT NULL,
  "group_results_json" text DEFAULT '[]' NOT NULL,
  "demographic_parity_difference" real,
  "disparate_impact_ratio" real,
  "has_small_sample_warning" integer DEFAULT 0 NOT NULL,
  "methodology_version" text NOT NULL,
  "scope_limitations_json" text DEFAULT '[]' NOT NULL,
  "evaluator_user_id" integer NOT NULL,
  "evaluator_name" text NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("dataset_id") REFERENCES "datasets"("id") ON DELETE SET NULL,
  FOREIGN KEY ("evaluator_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_fairness_evals_workspace" ON "fairness_evaluations" ("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_fairness_evals_created" ON "fairness_evaluations" ("created_at");
