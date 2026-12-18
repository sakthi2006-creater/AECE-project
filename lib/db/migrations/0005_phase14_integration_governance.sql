-- AECE 2.0 Phase 14 Complete Integration & Governance Integrity Migration
-- Strictly additive: extends existing tables cleanly without modifying or deleting any existing records.

ALTER TABLE "analyses" ADD COLUMN "critical_alerts_json" text DEFAULT '[]' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN "unresolved_conflicts_json" text DEFAULT '[]' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN "conflict_spread" real;
ALTER TABLE "analyses" ADD COLUMN "scoring_method_note" text;
ALTER TABLE "analyses" ADD COLUMN "optional_local_ai_note" text;
ALTER TABLE "analyses" ADD COLUMN "review_status" text DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN "reviewed_verdict" text;
ALTER TABLE "analyses" ADD COLUMN "review_reason" text;
ALTER TABLE "analyses" ADD COLUMN "reviewed_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL;
ALTER TABLE "analyses" ADD COLUMN "reviewed_at" integer;

ALTER TABLE "framework_scores" ADD COLUMN "outcome" text DEFAULT 'SUPPORTS' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN "reasoning" text;
ALTER TABLE "framework_scores" ADD COLUMN "supporting_evidence_json" text DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN "contradicting_evidence_json" text DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN "assumptions_json" text DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN "stakeholder_impacts_json" text DEFAULT '[]' NOT NULL;

CREATE TABLE IF NOT EXISTS "analysis_reviews" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "analysis_id" integer NOT NULL,
  "workspace_id" integer NOT NULL,
  "reviewer_user_id" integer NOT NULL,
  "reviewer_name" text NOT NULL,
  "stance" text NOT NULL,
  "verdict" text,
  "reason" text NOT NULL,
  "created_at" integer NOT NULL,
  FOREIGN KEY ("analysis_id") REFERENCES "analyses"("id") ON DELETE CASCADE,
  FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE,
  FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id")
);

CREATE INDEX IF NOT EXISTS "idx_analysis_reviews_analysis" ON "analysis_reviews" ("analysis_id");
CREATE INDEX IF NOT EXISTS "idx_analysis_reviews_workspace" ON "analysis_reviews" ("workspace_id");

ALTER TABLE "decisions" ADD COLUMN "workspace_id" integer REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_decisions_workspace" ON "decisions" ("workspace_id");

ALTER TABLE "feedback" ADD COLUMN "workspace_id" integer REFERENCES "workspaces"("id") ON DELETE SET NULL;
ALTER TABLE "feedback" ADD COLUMN "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL;

ALTER TABLE "ethical_weights" ADD COLUMN "workspace_id" integer REFERENCES "workspaces"("id") ON DELETE SET NULL;
ALTER TABLE "ethical_weights" ADD COLUMN "updated_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_weights_workspace" ON "ethical_weights" ("workspace_id");

ALTER TABLE "audit_events" ADD COLUMN "prev_hash" text;
ALTER TABLE "audit_events" ADD COLUMN "event_hash" text;

ALTER TABLE "fairness_evaluations" ADD COLUMN "excluded_invalid_outcome_rows" integer DEFAULT 0 NOT NULL;
ALTER TABLE "fairness_evaluations" ADD COLUMN "intersectional_json" text;
