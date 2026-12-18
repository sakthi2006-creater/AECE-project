import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { usersTable, workspacesTable } from "./core";
import { aiSystemsTable, datasetsTable } from "./registry";

export const riskItemsTable = sqliteTable(
  "risk_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    aiSystemId: integer("ai_system_id").references(() => aiSystemsTable.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").notNull(),
    nistFunction: text("nist_function").notNull().default("MAP"),
    likelihood: integer("likelihood").notNull(),
    impact: integer("impact").notNull(),
    inherentScore: integer("inherent_score").notNull(),
    residualLikelihood: integer("residual_likelihood").notNull(),
    residualImpact: integer("residual_impact").notNull(),
    residualScore: integer("residual_score").notNull(),
    inherentSeverity: text("inherent_severity").notNull(),
    residualSeverity: text("residual_severity").notNull(),
    ownerName: text("owner_name").notNull(),
    evidenceRefsJson: text("evidence_refs_json").notNull().default("[]"),
    mitigationPlan: text("mitigation_plan").notNull(),
    status: text("status").notNull().default("OPEN"),
    reviewDate: text("review_date").notNull(),
    historyJson: text("history_json").notNull().default("[]"),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("idx_risk_items_workspace").on(table.workspaceId),
    index("idx_risk_items_status").on(table.workspaceId, table.status),
  ],
);

export const fairnessEvaluationsTable = sqliteTable(
  "fairness_evaluations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    datasetId: integer("dataset_id").references(() => datasetsTable.id, {
      onDelete: "set null",
    }),
    datasetName: text("dataset_name").notNull(),
    evaluationName: text("evaluation_name").notNull(),
    protectedAttribute: text("protected_attribute").notNull(),
    positiveOutcomeLabel: text("positive_outcome_label").notNull(),
    referenceGroup: text("reference_group").notNull(),
    comparisonConvention: text("comparison_convention").notNull(),
    totalRows: integer("total_rows").notNull(),
    evaluatedRows: integer("evaluated_rows").notNull(),
    excludedMissingGroupRows: integer("excluded_missing_group_rows").notNull().default(0),
    excludedMissingOutcomeRows: integer("excluded_missing_outcome_rows").notNull().default(0),
    excludedInvalidOutcomeRows: integer("excluded_invalid_outcome_rows").notNull().default(0),
    groupResultsJson: text("group_results_json").notNull().default("[]"),
    intersectionalJson: text("intersectional_json"),
    demographicParityDifference: real("demographic_parity_difference"),
    disparateImpactRatio: real("disparate_impact_ratio"),
    hasSmallSampleWarning: integer("has_small_sample_warning", { mode: "boolean" })
      .notNull()
      .default(false),
    methodologyVersion: text("methodology_version").notNull(),
    scopeLimitationsJson: text("scope_limitations_json").notNull().default("[]"),
    evaluatorUserId: integer("evaluator_user_id")
      .notNull()
      .references(() => usersTable.id),
    evaluatorName: text("evaluator_name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("idx_fairness_evals_workspace").on(table.workspaceId),
    index("idx_fairness_evals_created").on(table.createdAt),
  ],
);
