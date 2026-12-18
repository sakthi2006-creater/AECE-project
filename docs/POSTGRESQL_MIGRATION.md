# AECE 2.0 — PostgreSQL Migration Architecture

AECE 2.0 now uses **PostgreSQL** via Drizzle ORM across all environments while keeping zero infrastructure cost:

| Environment | Driver / Engine | Persistence | Configuration |
|---|---|---|---|
| **Production (Render Free)** | `pg` (`node-postgres` Pool, TLS verified) | Neon Free PostgreSQL | `NODE_ENV=production` + `DATABASE_URL=<pooled Neon URI>` |
| **Local Development** | `@electric-sql/pglite` (WASM Postgres) | Local directory (`lib/db/pglite-data`) | Default when `DATABASE_URL` is unset (`PGLITE_DATA_DIR`) |
| **Automated Tests** | `@electric-sql/pglite` | Isolated in-memory (`:memory:`) or temp dir | `pgliteDataDir: ":memory:"` |

---

## 1. Schema & Migration Separation

- **Active PostgreSQL Schemas (`lib/db/src/schema/`):**
  All 8 active modules (`core`, `decisions`, `weights`, `registry`, `cognition`, `governance`, `risk_fairness`, `simulation_research`) use Drizzle `pg-core` (`pgTable`, `serial`, `integer`, `doublePrecision`, `boolean`, `text`, `timestamp(..., { withTimezone: true })`, indexes, and foreign keys with cascade/set-null behavior).
  Unused template schemas `messages.ts` and `conversations.ts` remain excluded from `lib/db/src/schema/index.ts`.
- **PostgreSQL Migrations (`lib/db/migrations-pg/`):**
  - `0001_pg_baseline_foundation.sql`
  - `0002_pg_domain_foundation.sql` (includes PL/pgSQL `aece_prevent_audit_mutation()` and append-only `UPDATE`/`DELETE` triggers on `audit_events`)
  - `0003_pg_risk_fairness_persistence.sql`
  - `0004_pg_simulation_research_engines.sql`
  - `0005_pg_integration_governance.sql`
- **Historical SQLite Preservation:**
  Existing SQLite files (`lib/db/sqlite.db` and `lib/db/migrations/*.sql`) remain completely untouched.

---

## 2. Startup & Health Behavior

- On server startup (`artifacts/api-server/src/index.ts`), `createDatabaseConnection()` verifies connectivity (`SELECT 1`), then `runAdditiveMigrations()` applies any pending `migrations-pg/*.sql` files inside per-file transactions tracked in `aece_schema_migrations`. Startup aborts cleanly if any migration fails.
- In `NODE_ENV=production`, startup **fails fast** if `DATABASE_URL` is missing or invalid; AECE never silently falls back to PGlite or SQLite in production.
- Health endpoints (`/api/v1/health/db`, `/api/v1/health/ready`, `/healthz`) distinguish:
  - `connected: true, migrationsOk: true` (`200 OK`)
  - `connected: true, migrationsOk: false` (`503` with `pendingMigrations`)
  - `connected: false` (`503` without exposing `DATABASE_URL` credentials)
- `AI_PROVIDER=disabled` keeps AECE's deterministic five-framework cognition engine active with zero external LLM calls.
