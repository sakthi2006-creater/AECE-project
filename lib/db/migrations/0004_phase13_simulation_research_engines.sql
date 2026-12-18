-- AECE 2.0 Phase 13 Simulation & Research Experiment Engines
-- Strictly additive: adds simulation_* and experiment_* workspace-scoped tables.

CREATE TABLE IF NOT EXISTS "simulation_scenarios" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "ai_system_id" integer,
  "name" text NOT NULL,
  "description" text NOT NULL,
  "decision_context" text NOT NULL,
  "stakeholders_json" text DEFAULT '[]' NOT NULL,
  "evidence_json" text DEFAULT '[]' NOT NULL,
  "selected_frameworks_json" text DEFAULT '[]' NOT NULL,
  "assumptions_json" text DEFAULT '[]' NOT NULL,
  "perspectives_json" text DEFAULT '[]' NOT NULL,
  "variations_json" text DEFAULT '[]' NOT NULL,
  "execution_config_json" text DEFAULT '{}' NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  "updated_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("ai_system_id") REFERENCES "ai_systems"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_sim_scenarios_workspace" ON "simulation_scenarios" ("workspace_id");

CREATE TABLE IF NOT EXISTS "simulation_runs" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "scenario_id" integer NOT NULL,
  "engine_version" text NOT NULL,
  "status" text NOT NULL,
  "input_snapshot_json" text NOT NULL,
  "initiated_by_user_id" integer NOT NULL,
  "started_at" integer NOT NULL,
  "completed_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("scenario_id") REFERENCES "simulation_scenarios"("id") ON DELETE CASCADE,
  FOREIGN KEY ("initiated_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_sim_runs_scenario" ON "simulation_runs" ("workspace_id", "scenario_id");

CREATE TABLE IF NOT EXISTS "simulation_results" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "run_id" integer NOT NULL,
  "workspace_id" integer NOT NULL,
  "variant_key" text NOT NULL,
  "variant_label" text NOT NULL,
  "verdict" text NOT NULL,
  "composite_score" real NOT NULL,
  "conflict_spread" real NOT NULL,
  "framework_results_json" text NOT NULL,
  "perspectives_json" text NOT NULL,
  "outcome_diff_json" text NOT NULL,
  "warnings_json" text DEFAULT '[]' NOT NULL,
  "limitations_json" text DEFAULT '[]' NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("run_id") REFERENCES "simulation_runs"("id") ON DELETE CASCADE,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_sim_results_run" ON "simulation_results" ("run_id");

CREATE TABLE IF NOT EXISTS "simulation_run_events" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "run_id" integer NOT NULL,
  "workspace_id" integer NOT NULL,
  "step_order" integer NOT NULL,
  "stage_name" text NOT NULL,
  "status" text NOT NULL,
  "detail" text NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("run_id") REFERENCES "simulation_runs"("id") ON DELETE CASCADE,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_sim_events_run" ON "simulation_run_events" ("run_id");

CREATE TABLE IF NOT EXISTS "research_experiments" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "project_id" integer,
  "name" text NOT NULL,
  "research_question" text NOT NULL,
  "hypothesis" text NOT NULL,
  "baseline_scenario_json" text NOT NULL,
  "selected_frameworks_json" text DEFAULT '[]' NOT NULL,
  "controlled_variables_json" text DEFAULT '[]' NOT NULL,
  "variations_json" text DEFAULT '[]' NOT NULL,
  "evaluation_config_json" text DEFAULT '{}' NOT NULL,
  "expected_observations" text,
  "methodology_notes" text NOT NULL,
  "created_by_user_id" integer NOT NULL,
  "created_at" integer NOT NULL,
  "updated_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_research_exp_workspace" ON "research_experiments" ("workspace_id");

CREATE TABLE IF NOT EXISTS "experiment_runs" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "workspace_id" integer NOT NULL,
  "experiment_id" integer NOT NULL,
  "engine_version" text NOT NULL,
  "methodology_version" text NOT NULL,
  "status" text NOT NULL,
  "input_snapshot_json" text NOT NULL,
  "repeatability_hash" text NOT NULL,
  "summary_json" text NOT NULL,
  "initiated_by_user_id" integer NOT NULL,
  "started_at" integer NOT NULL,
  "completed_at" integer NOT NULL,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("experiment_id") REFERENCES "research_experiments"("id") ON DELETE CASCADE,
  FOREIGN KEY ("initiated_by_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_exp_runs_experiment" ON "experiment_runs" ("workspace_id", "experiment_id");

CREATE TABLE IF NOT EXISTS "experiment_cases" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "run_id" integer NOT NULL,
  "workspace_id" integer NOT NULL,
  "case_key" text NOT NULL,
  "case_kind" text NOT NULL,
  "case_label" text NOT NULL,
  "input_json" text NOT NULL,
  "weights_json" text NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("run_id") REFERENCES "experiment_runs"("id") ON DELETE CASCADE,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_exp_cases_run" ON "experiment_cases" ("run_id");

CREATE TABLE IF NOT EXISTS "experiment_results" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "run_id" integer NOT NULL,
  "case_id" integer NOT NULL,
  "workspace_id" integer NOT NULL,
  "verdict" text NOT NULL,
  "composite_score" real NOT NULL,
  "conflict_spread" real NOT NULL,
  "evidence_coverage_pct" real NOT NULL,
  "confidence_level" text NOT NULL,
  "requires_human_review" integer DEFAULT 1 NOT NULL,
  "framework_outcomes_json" text NOT NULL,
  "missing_evidence_json" text NOT NULL,
  "uncertainty_note" text NOT NULL,
  "baseline_delta_json" text NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("run_id") REFERENCES "experiment_runs"("id") ON DELETE CASCADE,
  FOREIGN KEY ("case_id") REFERENCES "experiment_cases"("id") ON DELETE CASCADE,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_exp_results_run" ON "experiment_results" ("run_id");
