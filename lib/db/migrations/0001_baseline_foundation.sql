-- AECE 2.0 Phase 2.1 Baseline SQLite Migration
-- Additive and non-destructive: preserves all existing rows in decisions, feedback, and ethical_weights.

CREATE TABLE IF NOT EXISTS "decisions" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "scenario" text NOT NULL,
  "ethical_score" real NOT NULL,
  "decision" text NOT NULL,
  "explanation" text NOT NULL,
  "alternatives" text NOT NULL,
  "framework_scores" text NOT NULL,
  "is_overridden" integer DEFAULT 0 NOT NULL,
  "override_decision" text,
  "override_reason" text,
  "timestamp" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "feedback" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "decision_id" integer NOT NULL,
  "user_feedback" text NOT NULL,
  "comment" text,
  "timestamp" integer NOT NULL,
  FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON UPDATE NO ACTION ON DELETE NO ACTION
);

CREATE TABLE IF NOT EXISTS "ethical_weights" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "utilitarian" real DEFAULT 0.25 NOT NULL,
  "deontological" real DEFAULT 0.25 NOT NULL,
  "virtue" real DEFAULT 0.2 NOT NULL,
  "care" real DEFAULT 0.15 NOT NULL,
  "context" real DEFAULT 0.15 NOT NULL,
  "updated_at" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "aece_schema_migrations" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "name" text NOT NULL UNIQUE,
  "applied_at" integer NOT NULL
);
