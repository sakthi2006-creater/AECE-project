-- AECE 2.0 PostgreSQL Migration 0001: Baseline Foundation
-- Equivalent PostgreSQL structure for SQLite migration 0001_baseline_foundation.sql.

CREATE TABLE IF NOT EXISTS "decisions" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "scenario" TEXT NOT NULL,
  "ethical_score" DOUBLE PRECISION NOT NULL,
  "decision" TEXT NOT NULL,
  "explanation" TEXT NOT NULL,
  "alternatives" TEXT NOT NULL,
  "framework_scores" TEXT NOT NULL,
  "is_overridden" BOOLEAN DEFAULT FALSE NOT NULL,
  "override_decision" TEXT,
  "override_reason" TEXT,
  "timestamp" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS "feedback" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "decision_id" INTEGER NOT NULL REFERENCES "decisions"("id") ON UPDATE NO ACTION ON DELETE NO ACTION,
  "user_feedback" TEXT NOT NULL,
  "comment" TEXT,
  "timestamp" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS "ethical_weights" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "utilitarian" DOUBLE PRECISION DEFAULT 0.25 NOT NULL,
  "deontological" DOUBLE PRECISION DEFAULT 0.25 NOT NULL,
  "virtue" DOUBLE PRECISION DEFAULT 0.2 NOT NULL,
  "care" DOUBLE PRECISION DEFAULT 0.15 NOT NULL,
  "context" DOUBLE PRECISION DEFAULT 0.15 NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS "aece_schema_migrations" (
  "id" SERIAL PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL UNIQUE,
  "applied_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
