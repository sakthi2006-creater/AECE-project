# AECE 2.0 — Phase 1: Foundation Stabilization & Safe Baseline

**Date:** 2026-12-04  
**Project Root:** `D:\real project\AECE-project-main\AECE-project-main`  
**Status Tags Used:** `VERIFIED` | `FAILED` | `BLOCKED` | `NOT VERIFIED` | `RECOMMENDATION`

---

## 1. Executive Summary

Phase 1 audited the repository configuration, dependency graph, Python 3.14.3 ecosystem compatibility, database architecture, local AI readiness, and existing application baseline without modifying application source code, `package.json`, `pnpm-lock.yaml`, `node_modules`, or database contents.

- **Safe `.gitignore` Hardening (`VERIFIED`):** `.gitignore` was updated to exclude `.env` / `.env.*` (while preserving `!.env.example`), private keys/credentials, `backups/`, SQLite files (`*.db`, `*.db-shm`, `*.db-wal`, `*.sqlite*`), logs, temp files, build outputs, and Python virtual environments/caches while preserving all existing rules.
- **Agent Terminal Blocker (`BLOCKED`):** Agent `run_command` still returns `Access is denied..`, so SHA-256 hash comparison, SQLite `PRAGMA integrity_check`, SQLite table/row counts, Git initialization/author check, and `better-sqlite3`/`esbuild` runtime verification remain **NOT VERIFIED** from the agent and must be executed in your PowerShell terminal before Phase 2.
- **Node/pnpm & Python Warnings (`VERIFIED` / `RECOMMENDATION`):**
  1. `node_modules/.modules.yaml` records `"ignoredBuilds": ["esbuild@0.27.3", "better-sqlite3@12.8.0"]` and `"nodeLinker": "isolated"`, while `.npmrc` has `node-linker=hoisted`.
  2. **Python 3.14.3** introduces wheel/build risks for `shap` (C++ extensions / `numba`), `torch`, and legacy `lime` pins; **Python 3.12 or 3.13** is recommended for the Phase 5 `services/ai-engine` virtual environment.

---

## 2. Verified Project Root

- **Project Root (`VERIFIED`):** `D:\real project\AECE-project-main\AECE-project-main` contains `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `tsconfig.base.json`, `artifacts/`, `lib/`, `scripts/`, `docs/`, `backups/`, and `node_modules/`.
- **Opened Workspace Path (`VERIFIED`):** The outer directory `D:\real project\AECE-project-main` is one level above the actual project root.

---

## 3. Backup Hash Verification

- **Original Database (`VERIFIED`):** `lib/db/sqlite.db` exists and is readable on disk (`20,480` bytes, `application/octet-stream`).
- **Backup Database (`VERIFIED`):** `backups/sqlite-20261204-204807.db` exists and is readable on disk (`20,480` bytes, `application/octet-stream`), matching the byte size reported by the user.
- **SHA-256 Hash Comparison (`BLOCKED` / `NOT VERIFIED`):** Could not compute SHA-256 hashes from the agent because `run_command` returns `Access is denied..`. Run the PowerShell command in Section 15 to verify identical hashes.

---

## 4. SQLite Integrity and Table Summary

- **Integrity Check (`PRAGMA integrity_check`) (`BLOCKED` / `NOT VERIFIED`):** Cannot run SQLite/Node CLI commands from the agent due to `run_command` `Access is denied..`.
- **Actual Live Table & Row Counts (`NOT VERIFIED`):** While `lib/db/src/schema/decisions.ts` and `lib/db/src/schema/weights.ts` define 3 Drizzle tables (`decisions`, `feedback`, `ethical_weights`), actual tables and row counts inside `lib/db/sqlite.db` have not yet been queried read-only.
- **Data Integrity Status (`VERIFIED`):** Neither `lib/db/sqlite.db` nor `backups/sqlite-20261204-204807.db` was modified, overwritten, or migrated.

---

## 5. Git Initialization and Checkpoint Status

- **User-Reported Git CLI (`VERIFIED` by user output):** `Git 2.53.0.windows.1`; `.git` directory absent.
- **File Check (`VERIFIED`):** `.git/config` does not exist at `D:\real project\AECE-project-main\.git\config` or `D:\real project\AECE-project-main\AECE-project-main\.git\config`.
- **Git Initialization & Baseline Commit (`BLOCKED` / `NOT VERIFIED`):** Could not run `git init`, check `git config user.name` / `git config user.email`, review `git status` / `git diff --cached`, or create a commit because `run_command` is blocked.
- **No Remote / No Push (`VERIFIED`):** No remote repository was configured and nothing was pushed.

---

## 6. Sensitive-File Exclusion Verification

- **`.gitignore` Updated (`VERIFIED`):** Preserved all 49 existing lines in `.gitignore` and added exclusions for:
  - `.env`, `.env.*`, `!.env.example`
  - `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.crt`, `*credentials*.json`, `*service-account*.json`
  - `backups/`, `*.db`, `*.db-shm`, `*.db-wal`, `*.sqlite`, `*.sqlite3`
  - `logs/`, `*.log`, `*.tmp`, `*.temp`
  - `artifacts/*/dist/`, `.vite/`
  - `.venv/`, `venv/`, `__pycache__/`, `*.py[cod]`, `.pytest_cache/`
- **`.env.example` Check (`VERIFIED`):** Does not currently exist in the project root.
- **Full Filesystem Secret Scan (`BLOCKED` / `NOT VERIFIED`):** Neither `run_command` nor glob/directory-listing tools are available in this environment to enumerate all hidden dotfiles across subdirectories. User must inspect `git status --ignored` and `git diff --cached --name-only` before committing.

---

## 7. Node.js and pnpm Compatibility

- **Runtime Versions (`VERIFIED` by user output):** Node.js `24.13.1`, pnpm `11.10.0`.
- **Engine Constraints (`VERIFIED`):** None of the 11 `package.json` files specify an `"engines"` field. `tsconfig.base.json` targets `es2022` with `typescript ~5.9.2`.
- **Workspace Consistency (`VERIFIED`):**
  - `pnpm-workspace.yaml` includes `artifacts/*`, `lib/*`, `lib/integrations/*`, `scripts` and defines a `catalog:` (React `19.1.0`, Vite `7.3.0`, Tailwind `4.1.14`, Drizzle ORM `0.45.1`, Zod `3.25.76`, tsx `4.21.0`).
  - Minor mismatch (`VERIFIED`): `pnpm-workspace.yaml` has `lib/integrations/*`, while actual directories are `lib/integrations-openai-ai-react` and `lib/integrations-openai-ai-server` (covered by `lib/*`, and currently unused by `artifacts/*`).
- **Native Dependencies & Build Scripts (`VERIFIED WARNING`):**
  - `node_modules/.modules.yaml` (`nodeLinker: isolated`, `prunedAt: Fri, 04 Dec 2026 15:10:07 GMT`) records:
    `"ignoredBuilds": ["esbuild@0.27.3", "better-sqlite3@12.8.0"]`
  - On **Node.js 24.13.1**, `better-sqlite3@12.8.0` requires either a matching prebuilt binary or native compilation via `prebuild-install`/MSVC, and `ignoredBuilds` indicates its install/build script did not run during that install. `esbuild@0.27.3` also appears in `ignoredBuilds` (though `@esbuild/win32-x64@0.27.3` is present in `.modules.yaml`).
  - Furthermore, `.npmrc` currently contains `node-linker=hoisted`, which conflicts with the existing `isolated` layout in `node_modules/.modules.yaml`.
  - Actual runtime loading of `better-sqlite3` and `esbuild` is **`NOT VERIFIED`** from the agent.
- **Scripts Audit (`VERIFIED`):**
  - Root `package.json`: `build`, `typecheck`, `typecheck:libs` (**no** `lint` or `test` scripts exist yet).
  - `@workspace/aece`: `dev`, `build`, `serve`, `typecheck` (throws on startup if `PORT` or `BASE_PATH` are missing).
  - `@workspace/api-server`: `dev`, `build` (uses `esbuild`), `typecheck` (throws on startup if `PORT` is missing).
  - `@workspace/api-spec`: `codegen` (`orval --config ./orval.config.ts`).
  - `@workspace/db`: `push`, `push-force` (`drizzle-kit`).

---

## 8. Python Dependency Compatibility

- **Installed Python (`VERIFIED` by user output):** Python `3.14.3` (no existing Python source files, `requirements.txt`, `pyproject.toml`, or `.venv/` exist in the repo yet — `NOT VERIFIED` exhaustively via directory walk, none found in audited roots).
- **Compatibility Assessment for Python 3.14.3 (via ecosystem compatibility check):**
  - **FastAPI & Pydantic v2:** Supported on Python 3.14 (FastAPI `>=0.118.3` with Pydantic v2; **Pydantic v1 is unsupported on Python 3.14**).
  - **scikit-learn & NumPy:** Generally supported once matching `cp314` wheels exist, though bleeding-edge Python 3.14 builds can lag behind patch releases.
  - **Fairlearn:** Added Python 3.14 support in recent releases (requires Python `>=3.11`), assuming `numpy`/`scipy`/`scikit-learn` wheels resolve cleanly.
  - **PyTorch:** High risk on Python 3.14 — custom C++/CUDA wheel availability often lags on PyTorch wheel channels (`cp314` wheels may be missing or restricted).
  - **SHAP:** High risk on Python 3.14 — uses C++ extensions and dependencies like `numba` that frequently lag behind new Python C-APIs and fail source builds on Windows without MSVC.
  - **LIME:** High risk on Python 3.14 — upstream `marcotcr/lime` has legacy dependency pins (e.g., `pyDOE2`) that can fail resolution on newer Python releases.
- **Recommendation (`RECOMMENDATION`):** Install **Python 3.12.x (or 3.13.x)** alongside 3.14.3 (e.g., via `py -3.12 -m venv services/ai-engine/.venv`) for the Phase 5 `services/ai-engine` service, or verify `pip install --dry-run` on 3.14.3 before locking `pyproject.toml` / `requirements.txt`.

---

## 9. PostgreSQL Readiness

- **CLI / Server Status (`VERIFIED` by user output):** `psql` is not recognized in `PATH`; local PostgreSQL availability is **`NOT VERIFIED`** (may not be installed or not added to `PATH`).
- **Drizzle / Driver Mismatch (`VERIFIED`):**
  - `lib/db/package.json` includes both `better-sqlite3 ^12.8.0` and `pg ^8.20.0` (`@types/pg ^8.20.0`).
  - `lib/db/src/index.ts` and `lib/db/drizzle.config.ts` are strictly SQLite (`drizzle-orm/better-sqlite3`, `dialect: "sqlite"`).
  - `lib/db/src/schema/decisions.ts` and `weights.ts` use `sqliteTable`, `integer`, `real`, `text` (and static `.default(new Date())` bugs).
- **Temporary SQLite Continuation (`RECOMMENDATION`):** Existing endpoints can continue using SQLite temporarily during Phase 1–2 UI/shell work **once `better-sqlite3` native binding is verified working on Node 24.13.1**.
- **PostgreSQL Migration Requirements (for Phase 3):** Provision PostgreSQL 15/16+ (local service or Docker), write 31 normalized `pgTable` schemas in `lib/db/src/schema/`, generate Drizzle migrations, run `scripts/migrate-sqlite-to-pg.ts` from the verified backup, and validate counts/timestamps before retiring `sqlite.db`.

---

## 10. Docker Readiness

- **CLI Status (`VERIFIED` by user output):** `docker` is not recognized in `PATH`.
- **Repo Files (`VERIFIED`):** No `Dockerfile` or `docker-compose.yml` exists in the workspace yet.
- **Recommendation (`RECOMMENDATION`):** Prepare Dockerfiles and `docker-compose.yml` in Phase 13 as portable deployment artifacts, while keeping local native execution (`pnpm` + Python `.venv` + local PostgreSQL) fully supported without requiring Docker.

---

## 11. Ollama Readiness

- **CLI / Server Status (`VERIFIED` by user output):** Ollama client `0.40.17` is installed, **no running server detected**, and installed models are **`NOT VERIFIED`**.
- **Current Codebase Coupling (`VERIFIED`):**
  - `artifacts/api-server/src/lib/ethical-engine.ts` does **not** support Ollama; it only checks `AI_INTEGRATIONS_OPENAI_BASE_URL` and `AI_INTEGRATIONS_OPENAI_API_KEY` and hardcodes `model: "gpt-5.2"`.
  - `lib/integrations-openai-ai-server/src/client.ts` throws at module import time if those two OpenAI env vars are missing (currently unused).
- **Recommendation (`RECOMMENDATION`):** Build a provider-independent interface in Phase 5 (`OllamaProvider` as default local-first adapter via `OLLAMA_BASE_URL`, optional `OpenAICompatibleProvider`, and deterministic rule-based evaluation + honest `"provider_unavailable"` status when no LLM server/model is active). Never make Ollama or cloud LLMs a hard startup requirement.

---

## 12. Existing Architecture Findings (Baseline)

- **Entry Points (`VERIFIED`):**
  - Frontend: `artifacts/aece/index.html` → `src/main.tsx` → `src/App.tsx` (Wouter router + `Layout` + React Query).
  - Backend: `artifacts/api-server/src/index.ts` → `src/app.ts` + `src/lib/websocket.ts`.
  - Database: `lib/db/src/index.ts` → `lib/db/sqlite.db`.
- **Frontend Pages & Routes (`VERIFIED`):** `/` (`Dashboard`), `/scenario` (`ScenarioInput`), `/history` (`History`), `/governance` (`Governance`), fallback `not-found.tsx` (light-mode styling bug).
- **API Endpoints (`VERIFIED`):** `GET /api/healthz`, `POST /api/evaluate-action`, `POST /api/generate-scenario`, `GET /api/history`, `POST /api/feedback`, `GET /api/system-status`, `GET|PUT /api/weights`, `POST /api/override`.
- **Frontend-Backend & WebSocket (`VERIFIED`):** Orval-generated `@workspace/api-client-react` fetches `/api/*` via Vite proxy to `localhost:3001`; `use-websocket.ts` connects to `/ws` but misses `"decision_override"` broadcasts from `governance.ts`, and `governance.ts` never emits `"system_update"`.
- **Auth & Authorization (`VERIFIED ABSENT`):** No authentication, sessions, RBAC, workspace isolation, rate limiting, or security headers exist. Most routes lack Zod request validation (only `health.ts` uses `@workspace/api-zod`).
- **Tests & Linting (`VERIFIED ABSENT`):** No test runner (`vitest`, `jest`, `pytest`), test suites, or `lint` scripts are configured; `prettier` is a root devDependency without a config script.

---

## 13. Critical Blockers

1. **Agent `run_command` Blocked (`Access is denied..`):** Prevents automated verification of builds, typechecks, tests, hashes, SQLite queries, and Git commits by the agent.
2. **Backup Hash & SQLite Integrity Unverified:** `lib/db/sqlite.db` vs `backups/sqlite-20261204-204807.db` SHA-256 match and `PRAGMA integrity_check` are not yet verified.
3. **Git Baseline Commit Pending:** `.git` is not initialized yet and Git author identity (`user.name` / `user.email`) is not verified.
4. **Native Dependency Build Scripts Ignored:** `better-sqlite3@12.8.0` and `esbuild@0.27.3` are listed in `ignoredBuilds` in `node_modules/.modules.yaml`, and `.npmrc` (`node-linker=hoisted`) mismatches the current `isolated` `node_modules`.
5. **PostgreSQL & Python 3.12/3.13 Prerequisites:** `psql` is not in `PATH` (needed for Phase 3), and Python 3.14.3 carries ML wheel risks (`shap`, `torch`, `lime`) for Phase 5.

---

## 14. Recommended Architecture Decisions

1. **Keep SQLite read-compatible during Phase 2** (frontend design system, landing page, navigation shell) after verifying `better-sqlite3` works, then execute the PostgreSQL 31-table migration cleanly in Phase 3.
2. **Use `node-linker=hoisted` consistently OR revert `.npmrc` to `isolated` + `pnpm approve-builds`:** Pick one consistent layout and verify `pnpm run typecheck` and `better-sqlite3` load cleanly before Phase 2.
3. **Adopt Python 3.12 (or 3.13) for `services/ai-engine`** to ensure prebuilt binary wheels for `torch`, `shap`, `scikit-learn`, and `fairlearn` on Windows.
4. **Provider-Independent AI Layer:** Support Ollama local-first + optional OpenAI-compatible cloud + deterministic rule-based engine with explicit provenance labels and no `Math.random()` fallback scoring.

---

## 15. Phase 2 Implementation Prerequisites (Commands to Run Manually)

Before starting Phase 2, run these steps in PowerShell inside `D:\real project\AECE-project-main\AECE-project-main` and share the output:

```powershell
cd "D:\real project\AECE-project-main\AECE-project-main"

# 1. Verify SHA-256 hashes of original and backup SQLite databases
Get-FileHash "lib\db\sqlite.db", "backups\sqlite-20261204-204807.db" -Algorithm SHA256

# 2. Verify SQLite integrity + list tables & row counts (read-only)
# If better-sqlite3 fails due to ignoredBuilds, report the error without forcing anything:
node -e "const DB=require('./lib/db/node_modules/better-sqlite3'); const db=new DB('lib/db/sqlite.db',{readonly:true}); console.log('integrity:', db.pragma('integrity_check')); const tables=db.prepare(\"SELECT name FROM sqlite_master WHERE type='table'\").all(); console.log('tables:', tables); for(const t of tables){ console.log(t.name, db.prepare('SELECT COUNT(*) as c FROM \"'+t.name+'\"').get()); }"

# 3. Verify baseline typecheck
pnpm run typecheck

# 4. Check Git author identity before initializing
git config --global user.name
git config --global user.email
```

Only if `user.name` and `user.email` are both configured (and SHA-256 hashes match), initialize the safe baseline commit:

```powershell
git init
git status --short
# Verify NO .db, backups/, .env, or key files appear above, then:
git add .
git status --short
git commit -m "chore: AECE 2.0 Phase 1 safe baseline"
```
