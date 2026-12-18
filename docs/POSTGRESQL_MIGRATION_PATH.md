# AECE 2.0 — PostgreSQL Migration Path (Deferred to Phase 3)

## Why SQLite Remains Active in Phase 2.1
- PostgreSQL (`psql`) is not currently verified on the host machine (`Phase 1` check).
- `lib/db/sqlite.db` already holds 4 user decision records (`decisions: 4`, `ethical_weights: 0`, `feedback: 0`).
- Phase 2.1 stabilizes the active SQLite connection, resolves the static `.default(new Date())` Drizzle bug (`$defaultFn(() => new Date())`), enables foreign keys & WAL mode, and introduces additive migration tracking (`aece_schema_migrations`) without touching existing rows.

## Phase 3 Migration Plan (Non-Destructive)
1. **Verify PostgreSQL 15/16+ Runtime:** Provision PostgreSQL locally or via Docker and verify `DATABASE_URL` connectivity.
2. **Fresh SQLite Snapshot:** Create a new timestamped backup of `lib/db/sqlite.db` (`backups/sqlite-<ts>.db`) and verify SHA-256 hash + `PRAGMA integrity_check`.
3. **Normalized `pgTable` Schemas:** Define the normalized PostgreSQL tables in `lib/db/src/schema/pg/` (users, organizations, workspaces, projects, ai_systems, models, datasets, analyses, framework_scores, evidence, stakeholders, risk_assessments, fairness_assessments, reviews, overrides, append-only `audit_events`, experiments, simulation_runs, reports) using `drizzle-orm/node-postgres` and `pg`.
4. **Update `drizzle.config.ts`:** Switch dialect to `postgresql` with explicit `migrations/` output directory.
5. **Idempotent Data Migration Script (`scripts/migrate-sqlite-to-pg.ts`):**
   - Read from the verified SQLite backup read-only.
   - Insert existing `decisions`, `feedback`, and `ethical_weights` inside a PostgreSQL transaction.
   - Advance PostgreSQL sequences (`setval`) to match migrated IDs.
   - Verify exact row counts, JSON fields (`alternatives`, `framework_scores`), override states, and timestamps match SQLite 1:1.
6. **Retire SQLite Binary:** Only after integration tests pass against PostgreSQL, remove `lib/db/sqlite.db` from active runtime usage (already excluded by `.gitignore`).
