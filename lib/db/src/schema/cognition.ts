import { pgTable, serial, integer, text, doublePrecision, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { projectsTable, usersTable, workspacesTable } from "./core";
import { aiSystemsTable } from "./registry";
import { decisionsTable } from "./decisions";

export const analysesTable = pgTable(
  "analyses",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
    aiSystemId: integer("ai_system_id").references(() => aiSystemsTable.id, {
      onDelete: "set null",
    }),
    legacyDecisionId: integer("legacy_decision_id").references(() => decisionsTable.id, {
      onDelete: "set null",
    }),
    mode: text("mode").notNull().default("human"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    context: text("context"),
    decisionOwner: text("decision_owner"),
    decisionType: text("decision_type"),
    intendedOutcomes: text("intended_outcomes"),
    benefits: text("benefits"),
    potentialHarms: text("potential_harms"),
    safeguards: text("safeguards"),
    additionalContext: text("additional_context"),
    status: text("status").notNull().default("completed"),
    verdict: text("verdict").notNull(),
    compositeScore: doublePrecision("composite_score").notNull(),
    evaluationMethod: text("evaluation_method").notNull().default("rule-based"),
    assessmentVersion: text("assessment_version").notNull().default("aece-2.0-rules-v1"),
    confidenceLevel: text("confidence_level").notNull().default("moderate"),
    uncertaintyNotes: text("uncertainty_notes").notNull(),
    requiresHumanReview: boolean("requires_human_review").notNull().default(false),
    criticalAlertsJson: text("critical_alerts_json").notNull().default("[]"),
    unresolvedConflictsJson: text("unresolved_conflicts_json").notNull().default("[]"),
    conflictSpread: doublePrecision("conflict_spread"),
    scoringMethodNote: text("scoring_method_note"),
    optionalLocalAiNote: text("optional_local_ai_note"),
    reviewStatus: text("review_status").notNull().default("PENDING"),
    reviewedVerdict: text("reviewed_verdict"),
    reviewReason: text("review_reason"),
    reviewedByUserId: integer("reviewed_by_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_analyses_workspace").on(table.workspaceId),
    index("idx_analyses_created").on(table.createdAt),
  ],
);

export const analysisRunsTable = pgTable(
  "analysis_runs",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    modelIdentifier: text("model_identifier"),
    evaluationMethod: text("evaluation_method").notNull(),
    durationMs: integer("duration_ms").notNull().default(0),
    status: text("status").notNull().default("completed"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_analysis_runs_analysis").on(table.analysisId)],
);

export const stakeholdersTable = pgTable(
  "stakeholders",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    groupType: text("group_type").notNull().default("affected"),
    impactSummary: text("impact_summary").notNull(),
    vulnerabilityNote: text("vulnerability_note"),
  },
  (table) => [index("idx_stakeholders_analysis").on(table.analysisId)],
);

export const evidenceTable = pgTable(
  "evidence",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("supporting"),
    summary: text("summary").notNull(),
    sourceRef: text("source_ref"),
  },
  (table) => [index("idx_evidence_analysis").on(table.analysisId)],
);

export const frameworkScoresTable = pgTable(
  "framework_scores",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    framework: text("framework").notNull(),
    outcome: text("outcome").notNull().default("SUPPORTS"),
    score: doublePrecision("score").notNull(),
    weightApplied: doublePrecision("weight_applied").notNull(),
    reasoning: text("reasoning"),
    principlesJson: text("principles_json").notNull().default("[]"),
    supportingEvidenceJson: text("supporting_evidence_json").notNull().default("[]"),
    contradictingEvidenceJson: text("contradicting_evidence_json").notNull().default("[]"),
    assumptionsJson: text("assumptions_json").notNull().default("[]"),
    stakeholderImpactsJson: text("stakeholder_impacts_json").notNull().default("[]"),
    benefitsJson: text("benefits_json").notNull().default("[]"),
    harmsJson: text("harms_json").notNull().default("[]"),
    concernsJson: text("concerns_json").notNull().default("[]"),
    missingEvidenceJson: text("missing_evidence_json").notNull().default("[]"),
    recommendationsJson: text("recommendations_json").notNull().default("[]"),
    uncertaintyNote: text("uncertainty_note").notNull(),
    rulesAppliedJson: text("rules_applied_json").notNull().default("[]"),
  },
  (table) => [index("idx_framework_scores_analysis").on(table.analysisId)],
);

export const alternativesTable = pgTable(
  "alternatives",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    rationale: text("rationale").notNull(),
    tradeoffs: text("tradeoffs"),
  },
  (table) => [index("idx_alternatives_analysis").on(table.analysisId)],
);

export const recommendationsTable = pgTable(
  "recommendations",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    priority: text("priority").notNull().default("medium"),
    action: text("action").notNull(),
    rationale: text("rationale").notNull(),
  },
  (table) => [index("idx_recommendations_analysis").on(table.analysisId)],
);

export const analysisReviewsTable = pgTable(
  "analysis_reviews",
  {
    id: serial("id").primaryKey(),
    analysisId: integer("analysis_id")
      .notNull()
      .references(() => analysesTable.id, { onDelete: "cascade" }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    reviewerUserId: integer("reviewer_user_id")
      .notNull()
      .references(() => usersTable.id),
    reviewerName: text("reviewer_name").notNull(),
    stance: text("stance").notNull(),
    verdict: text("verdict"),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_analysis_reviews_analysis").on(table.analysisId),
    index("idx_analysis_reviews_workspace").on(table.workspaceId),
  ],
);
