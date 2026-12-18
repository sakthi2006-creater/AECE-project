-- AECE 2.0 PostgreSQL Migration 0005: Integration & Governance Integrity
-- Equivalent PostgreSQL structure for SQLite migration 0005_phase14_integration_governance.sql.

ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "critical_alerts_json" TEXT DEFAULT '[]' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "unresolved_conflicts_json" TEXT DEFAULT '[]' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "conflict_spread" DOUBLE PRECISION;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "scoring_method_note" TEXT;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "optional_local_ai_note" TEXT;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "review_status" TEXT DEFAULT 'PENDING' NOT NULL;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "reviewed_verdict" TEXT;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "review_reason" TEXT;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "reviewed_by_user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL;
ALTER TABLE "analyses" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMPTZ;

ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "outcome" TEXT DEFAULT 'SUPPORTS' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "reasoning" TEXT;
ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "supporting_evidence_json" TEXT DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "contradicting_evidence_json" TEXT DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "assumptions_json" TEXT DEFAULT '[]' NOT NULL;
ALTER TABLE "framework_scores" ADD COLUMN IF NOT EXISTS "stakeholder_impacts_json" TEXT DEFAULT '[]' NOT NULL;

CREATE TABLE IF NOT EXISTS "analysis_reviews" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "analysis_id" INTEGER NOT NULL REFERENCES "analyses"("id") ON DELETE CASCADE,
  "workspace_id" INTEGER NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "reviewer_user_id" INTEGER NOT NULL REFERENCES "users"("id"),
  "reviewer_name" TEXT NOT NULL,
  "stance" TEXT NOT NULL,
  "verdict" TEXT,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_analysis_reviews_analysis" ON "analysis_reviews" ("analysis_id");
CREATE INDEX IF NOT EXISTS "idx_analysis_reviews_workspace" ON "analysis_reviews" ("workspace_id");

ALTER TABLE "decisions" ADD COLUMN IF NOT EXISTS "workspace_id" INTEGER REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_decisions_workspace" ON "decisions" ("workspace_id");

ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "workspace_id" INTEGER REFERENCES "workspaces"("id") ON DELETE SET NULL;
ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "actor_user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL;

ALTER TABLE "ethical_weights" ADD COLUMN IF NOT EXISTS "workspace_id" INTEGER REFERENCES "workspaces"("id") ON DELETE SET NULL;
ALTER TABLE "ethical_weights" ADD COLUMN IF NOT EXISTS "updated_by_user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_weights_workspace" ON "ethical_weights" ("workspace_id");

ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "prev_hash" TEXT;
ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "event_hash" TEXT;

ALTER TABLE "fairness_evaluations" ADD COLUMN IF NOT EXISTS "excluded_invalid_outcome_rows" INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE "fairness_evaluations" ADD COLUMN IF NOT EXISTS "intersectional_json" TEXT;
