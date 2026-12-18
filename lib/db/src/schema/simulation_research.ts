import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projectsTable, usersTable, workspacesTable } from "./core";
import { aiSystemsTable } from "./registry";

export const simulationScenariosTable = sqliteTable(
  "simulation_scenarios",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    aiSystemId: integer("ai_system_id").references(() => aiSystemsTable.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    description: text("description").notNull(),
    decisionContext: text("decision_context").notNull(),
    stakeholdersJson: text("stakeholders_json").notNull().default("[]"),
    evidenceJson: text("evidence_json").notNull().default("[]"),
    selectedFrameworksJson: text("selected_frameworks_json").notNull().default("[]"),
    assumptionsJson: text("assumptions_json").notNull().default("[]"),
    perspectivesJson: text("perspectives_json").notNull().default("[]"),
    variationsJson: text("variations_json").notNull().default("[]"),
    executionConfigJson: text("execution_config_json").notNull().default("{}"),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_sim_scenarios_workspace").on(table.workspaceId)],
);

export const simulationRunsTable = sqliteTable(
  "simulation_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    scenarioId: integer("scenario_id")
      .notNull()
      .references(() => simulationScenariosTable.id, { onDelete: "cascade" }),
    engineVersion: text("engine_version").notNull(),
    status: text("status").notNull(),
    inputSnapshotJson: text("input_snapshot_json").notNull(),
    initiatedByUserId: integer("initiated_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    completedAt: integer("completed_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_sim_runs_scenario").on(table.workspaceId, table.scenarioId)],
);

export const simulationResultsTable = sqliteTable(
  "simulation_results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => simulationRunsTable.id, { onDelete: "cascade" }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    variantKey: text("variant_key").notNull(),
    variantLabel: text("variant_label").notNull(),
    verdict: text("verdict").notNull(),
    compositeScore: real("composite_score").notNull(),
    conflictSpread: real("conflict_spread").notNull(),
    frameworkResultsJson: text("framework_results_json").notNull(),
    perspectivesJson: text("perspectives_json").notNull(),
    outcomeDiffJson: text("outcome_diff_json").notNull(),
    warningsJson: text("warnings_json").notNull().default("[]"),
    limitationsJson: text("limitations_json").notNull().default("[]"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_sim_results_run").on(table.runId)],
);

export const simulationRunEventsTable = sqliteTable(
  "simulation_run_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => simulationRunsTable.id, { onDelete: "cascade" }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    stepOrder: integer("step_order").notNull(),
    stageName: text("stage_name").notNull(),
    status: text("status").notNull(),
    detail: text("detail").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_sim_events_run").on(table.runId)],
);

export const researchExperimentsTable = sqliteTable(
  "research_experiments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    researchQuestion: text("research_question").notNull(),
    hypothesis: text("hypothesis").notNull(),
    baselineScenarioJson: text("baseline_scenario_json").notNull(),
    selectedFrameworksJson: text("selected_frameworks_json").notNull().default("[]"),
    controlledVariablesJson: text("controlled_variables_json").notNull().default("[]"),
    variationsJson: text("variations_json").notNull().default("[]"),
    evaluationConfigJson: text("evaluation_config_json").notNull().default("{}"),
    expectedObservations: text("expected_observations"),
    methodologyNotes: text("methodology_notes").notNull(),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_research_exp_workspace").on(table.workspaceId)],
);

export const experimentRunsTable = sqliteTable(
  "experiment_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    experimentId: integer("experiment_id")
      .notNull()
      .references(() => researchExperimentsTable.id, { onDelete: "cascade" }),
    engineVersion: text("engine_version").notNull(),
    methodologyVersion: text("methodology_version").notNull(),
    status: text("status").notNull(),
    inputSnapshotJson: text("input_snapshot_json").notNull(),
    repeatabilityHash: text("repeatability_hash").notNull(),
    summaryJson: text("summary_json").notNull(),
    initiatedByUserId: integer("initiated_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    completedAt: integer("completed_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_exp_runs_experiment").on(table.workspaceId, table.experimentId)],
);

export const experimentCasesTable = sqliteTable(
  "experiment_cases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => experimentRunsTable.id, { onDelete: "cascade" }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    caseKey: text("case_key").notNull(),
    caseKind: text("case_kind").notNull(),
    caseLabel: text("case_label").notNull(),
    inputJson: text("input_json").notNull(),
    weightsJson: text("weights_json").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_exp_cases_run").on(table.runId)],
);

export const experimentResultsTable = sqliteTable(
  "experiment_results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => experimentRunsTable.id, { onDelete: "cascade" }),
    caseId: integer("case_id")
      .notNull()
      .references(() => experimentCasesTable.id, { onDelete: "cascade" }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    verdict: text("verdict").notNull(),
    compositeScore: real("composite_score").notNull(),
    conflictSpread: real("conflict_spread").notNull(),
    evidenceCoveragePct: real("evidence_coverage_pct").notNull(),
    confidenceLevel: text("confidence_level").notNull(),
    requiresHumanReview: integer("requires_human_review", { mode: "boolean" })
      .notNull()
      .default(true),
    frameworkOutcomesJson: text("framework_outcomes_json").notNull(),
    missingEvidenceJson: text("missing_evidence_json").notNull(),
    uncertaintyNote: text("uncertainty_note").notNull(),
    baselineDeltaJson: text("baseline_delta_json").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_exp_results_run").on(table.runId)],
);
