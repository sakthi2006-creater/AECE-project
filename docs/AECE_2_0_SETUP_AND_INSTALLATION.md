# AECE 2.0 — Setup and Installation Guide

## 1. Prerequisites

- **Node.js:** v20+ (LTS recommended; tested with Node native `node:test` and `tsx`)
- **pnpm:** Workspace package manager (monorepo uses `pnpm` workspaces and `catalog:` dependencies)
- **Operating System:** Windows PowerShell 5.1+ / macOS / Linux
- **Optional Local AI:** [Ollama](https://ollama.com/) running locally at `http://127.0.0.1:11434` (default model `llama3.2`). AECE 2.0 operates fully via its deterministic rule-based cognition engine even when Ollama is offline.

---

## 2. Repository Layout

```text
AECE-project-main/AECE-project-main/
├── artifacts/
│   ├── aece/                 # React 19 + Vite + Tailwind frontend (port 5173)
│   └── api-server/           # Node + Express + TypeScript backend (port 3001)
├── lib/
│   ├── api-zod/              # Shared Zod re-exports/schemas
│   └── db/                   # Drizzle ORM schemas, additive SQL migrations & sqlite.db
├── docs/                     # Reports, user guide, API docs & deployment guides
├── package.json              # Root workspace scripts (typecheck, test, build)
└── pnpm-workspace.yaml       # Workspace package definitions
```

---

## 3. Installation

From the repository root (`D:\real project\AECE-project-main\AECE-project-main`):

```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"
pnpm install
```

> **Note:** Do **not** run `pnpm --filter @workspace/db run build` — `@workspace/db` exports TypeScript source directly and has no `build` script in `lib/db/package.json`.

---

## 4. Environment Configuration

Backend configuration is validated at startup in `artifacts/api-server/src/config/env.ts`:

| Variable | Default (Dev) | Required in Prod | Description |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | Runtime mode (`development`, `test`, `production`) |
| `PORT` | `3001` (backend) / `5173` (frontend) | Yes | Explicit listening port; **keep backend (`3001`) and frontend (`5173`) separate** |
| `CORS_ORIGIN` | `http://localhost:5173,http://127.0.0.1:5173` | Yes (cannot be `*`) | Comma-separated allowed browser origins |
| `LOG_LEVEL` | `info` | Optional | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`) |
| `REQUEST_BODY_LIMIT` | `1mb` | Optional | Express JSON / URL-encoded body size limit |
| `SQLITE_DB_PATH` | `lib/db/sqlite.db` | Optional | Override SQLite database path (or `:memory:` for tests) |
| `AI_PROVIDER` | `ollama` | Optional | `ollama`, `disabled`, or `openai` (requires explicit `CLOUD_AI_ENABLED=true`) |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Optional | Local Ollama endpoint |
| `OLLAMA_MODEL` | `llama3.2` | Optional | Local Ollama model tag |
| `OLLAMA_TIMEOUT_MS` | `5000` | Optional | Timeout in ms (`500`–`60000`) |
| `CLOUD_AI_ENABLED` | `false` | Optional | Must be `true` to permit OpenAI calls; keeps AECE local-first by default |
| `BASE_PATH` / `VITE_BASE_PATH` | `/` | Optional | Frontend router base path during Vite dev/build |

---

## 5. Database Setup, Additive Migrations & Backup

AECE uses SQLite (`lib/db/sqlite.db`) with `foreign_keys = ON`, `busy_timeout = 5000`, and `WAL` journal mode.

- **Automatic Additive Migrations:** On server startup, `runAdditiveMigrations()` (`lib/db/src/migrator.ts`) checks `aece_schema_migrations` and executes any pending `.sql` files in `lib/db/migrations/` inside a SQLite transaction, preserving all existing tables and rows:
  - Initial schema & workspaces/users/cognition/registry/audit tables
  - `0003_phase12_risk_fairness_persistence.sql` (`risk_items`, `fairness_evaluations`)
  - `0004_phase13_simulation_research_engines.sql` (`simulation_scenarios`, `simulation_runs`, `simulation_results`, `simulation_run_events`, `research_experiments`, `experiment_runs`, `experiment_cases`)
  - `0005_phase14_integration_governance.sql` (`analysis_reviews`, audit `prev_hash`/`event_hash`, workspace scoping on legacy tables, extended cognition/fairness columns)
- **Manual Backup (Recommended Before Upgrades):**
  Stop the backend cleanly (`Ctrl+C`) or run SQLite online backup, then copy `lib/db/sqlite.db` (and `-wal`/`-shm` if present) to a timestamped backup directory outside the repo.

---

## 6. Running Locally in Development (Windows PowerShell)

Use **two separate PowerShell terminals** so `$env:PORT` does not collide between backend and frontend:

**Terminal 1 — Backend API Server (`http://localhost:3001`):**
```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"
Remove-Item Env:PORT -ErrorAction SilentlyContinue
$env:NODE_ENV = "development"
$env:PORT = "3001"
$env:CORS_ORIGIN = "http://localhost:5173,http://127.0.0.1:5173"
pnpm --filter @workspace/api-server run dev
```

**Terminal 2 — Vite Frontend (`http://localhost:5173`):**
```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm --filter @workspace/aece run dev
```

**Verify Local Runtime:**
```powershell
Invoke-RestMethod http://localhost:3001/api/v1/health/live
Invoke-RestMethod http://localhost:5173/api/v1/health/live
Invoke-RestMethod http://localhost:5173/api/v1/auth/me
```
Open `http://localhost:5173` in your browser.

---

## 7. Production Build & Verification Commands

Run from repository root:

```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm run typecheck
pnpm run test
pnpm run build
```

Production artifacts built:
- Backend CommonJS bundle: `artifacts/api-server/dist/index.cjs`
- Frontend static bundle: `artifacts/aece/dist/public/`

To run the compiled backend bundle directly:
```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"
$env:NODE_ENV = "production"
$env:PORT = "3001"
$env:CORS_ORIGIN = "http://localhost:5173"
node artifacts/api-server/dist/index.cjs
```
