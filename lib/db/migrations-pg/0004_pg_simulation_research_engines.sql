-- AECE 2.0 PostgreSQL Migration 0004: Simulation & Research Experiment Engines
-- Equivalent PostgreSQL structure for SQLite migration 0004_phase13_simulation_research_engines.sql.

CREATE TABLE IF NOT EXISTS "simulation_scenarios" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "ai_system_id" INTEGER REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "decision_context" TEXT NOT NULL,
  "stakeholders_json" TEXT DEFAULT '[]' NOT NULL,
  "evidence_json" TEXT DEFAULT '[]' NOT NULL,
  "selected_frameworks_json" TEXT DEFAULT '[]' NOT NULL,
  "assumptions_json" TEXT DEFAULT '[]' NOT NULL,
  "perspectives_json" TEXT DEFAULT '[]' NOT NULL,
  "variations_json" TEXT DEFAULT '[]' NOT NULL,
  "execution_config_json" TEXT DEFAULT '{}' NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sim_scenarios_workspace" ON "simulation_scenarios" ("workspace_id");

CREATE TABLE IF NOT EXISTS "simulation_runs" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "scenario_id" INTEGER NOT NULL REFERENCES "simulation_scenarios"("id") ON DELETE CASCADE,
  "engine_version" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "input_snapshot_json" TEXT NOT NULL,
  "initiated_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "started_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "completed_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sim_runs_scenario" ON "simulation_runs" ("workspace_id", "scenario_id");

CREATE TABLE IF NOT EXISTS "simulation_results" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "run_id" INTEGER NOT NULL REFERENCES "simulation_runs"("id") ON DELETE CASCADE,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "variant_key" TEXT NOT NULL,
  "variant_label" TEXT NOT NULL,
  "verdict" TEXT NOT NULL,
  "composite_score" DOUBLE PRECISION NOT NULL,
  "conflict_spread" DOUBLE PRECISION NOT NULL,
  "framework_results_json" TEXT NOT NULL,
  "perspectives_json" TEXT NOT NULL,
  "outcome_diff_json" TEXT NOT NULL,
  "warnings_json" TEXT DEFAULT '[]' NOT NULL,
  "limitations_json" TEXT DEFAULT '[]' NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sim_results_run" ON "simulation_results" ("run_id");

CREATE TABLE IF NOT EXISTS "simulation_run_events" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "run_id" INTEGER NOT NULL REFERENCES "simulation_runs"("id") ON DELETE CASCADE,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "step_order" INTEGER NOT NULL,
  "stage_name" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sim_events_run" ON "simulation_run_events" ("run_id");

CREATE TABLE IF NOT EXISTS "research_experiments" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "project_id" INTEGER REFERENCES "projects"("id") ON DELETE SET NULL,
  "name" TEXT NOT NULL,
  "research_question" TEXT NOT NULL,
  "hypothesis" TEXT NOT NULL,
  "baseline_scenario_json" TEXT NOT NULL,
  "selected_frameworks_json" TEXT DEFAULT '[]' NOT NULL,
  "controlled_variables_json" TEXT DEFAULT '[]' NOT NULL,
  "variations_json" TEXT DEFAULT '[]' NOT NULL,
  "evaluation_config_json" TEXT DEFAULT '{}' NOT NULL,
  "expected_observations" TEXT,
  "methodology_notes" TEXT NOT NULL,
  "created_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_research_exp_workspace" ON "research_experiments" ("workspace_id");

CREATE TABLE IF NOT EXISTS "experiment_runs" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "experiment_id" INTEGER NOT NULL REFERENCES "research_experiments"("id") ON DELETE CASCADE,
  "engine_version" TEXT NOT NULL,
  "methodology_version" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "input_snapshot_json" TEXT NOT NULL,
  "repeatability_hash" TEXT NOT NULL,
  "summary_json" TEXT NOT NULL,
  "initiated_by_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "started_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  "completed_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_exp_runs_experiment" ON "experiment_runs" ("workspace_id", "experiment_id");

CREATE TABLE IF NOT EXISTS "experiment_cases" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "run_id" INTEGER NOT NULL REFERENCES "experiment_runs"("id") ON DELETE CASCADE,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "case_key" TEXT NOT NULL,
  "case_kind" TEXT NOT NULL,
  "case_label" TEXT NOT NULL,
  "input_json" TEXT NOT NULL,
  "weights_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_exp_cases_run" ON "experiment_cases" ("run_id");

CREATE TABLE IF NOT EXISTS "experiment_results" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "run_id" INTEGER NOT NULL REFERENCES "experiment_runs"("id") ON DELETE CASCADE,
  "case_id" INTEGER NOT NULL REFERENCES "experiment_cases"("id") ON DELETE CASCADE,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "verdict" TEXT NOT NULL,
  "composite_score" DOUBLE PRECISION NOT NULL,
  "conflict_spread" DOUBLE PRECISION NOT NULL,
  "evidence_coverage_pct" DOUBLE PRECISION NOT NULL,
  "confidence_level" TEXT NOT NULL,
  "requires_human_review" BOOLEAN DEFAULT TRUE NOT NULL,
  "framework_outcomes_json" TEXT NOT NULL,
  "missing_evidence_json" TEXT NOT NULL,
  "uncertainty_note" TEXT NOT NULL,
  "baseline_delta_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_exp_results_run" ON "experiment_results" ("run_id");
