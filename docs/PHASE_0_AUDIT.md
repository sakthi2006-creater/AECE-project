# AECE 2.0 — Phase 0 Repository Audit & Architecture Baseline

**Audit Date:** 2026-12-04  
**Workspace Root:** `d:\real project\AECE-project-main\AECE-project-main\` (nested one level below `d:\real project\AECE-project-main\`)

---

## 1. Environment & Execution Constraints Observed During Phase 0

1. **Nested Workspace Structure:** All project files live inside `d:\real project\AECE-project-main\AECE-project-main\`, not the outer folder.
2. **Git Repository Status:** `.git/HEAD` and `.git/index` were not found at either the outer root or inner root (this appears to be an extracted archive rather than an initialized Git repository).
3. **Command Execution Blocked (`Access is denied..`):** All shell invocations via `run_command` failed with `Command failed to run: Access is denied..`. Consequently:
   - `git status` / branch creation could not be executed.
   - `lib/db/sqlite.db` (20,480 bytes) could not be copied/backed up via binary-safe OS commands or inspected for existing row counts.
   - `pnpm install` (which previously failed on Windows symlink `EPERM` before `node-linker=hoisted` was added to `.npmrc`), `pnpm typecheck`, `pnpm build`, `orval` codegen, `drizzle-kit`, Python `venv`, and `pytest` could not be executed.

---

## 2. Workspace Package Inventory (`pnpm-workspace.yaml` & `pnpm-lock.yaml`)

The monorepo contains **11 workspace importers**:

| Package | Path | Role | Key Dependencies / Scripts |
|---|---|---|---|
| `workspace` | `.` | Root monorepo | `typescript ~5.9.2`, `prettier ^3.8.1`; `build`, `typecheck`, `typecheck:libs` |
| `@workspace/aece` | `artifacts/aece` | React 19 + Vite 7 + Tailwind v4 frontend | `react`, `wouter`, `@tanstack/react-query`, `recharts`, `three`, `@react-three/fiber`, `@react-three/drei`, Radix UI |
| `@workspace/api-server` | `artifacts/api-server` | Express 5 + WebSocket (`ws`) API server | `express ^5`, `ws`, `openai ^6.32.0`, `drizzle-orm`, `pino`, `esbuild`, `tsx` |
| `@workspace/mockup-sandbox` | `artifacts/mockup-sandbox` | Vite UI preview sandbox (empty `modules = {}`) | React 19, Vite 7, Tailwind v4, `chokidar`, `fast-glob` |
| `@workspace/db` | `lib/db` | Drizzle ORM + SQLite (`better-sqlite3`) + unused `pg` dep | `better-sqlite3 ^12.8.0`, `pg ^8.20.0`, `drizzle-orm`, `drizzle-zod`, `drizzle-kit` |
| `@workspace/api-spec` | `lib/api-spec` | OpenAPI 3.1.0 spec + Orval config | `orval ^8.5.2`; `codegen` script |
| `@workspace/api-zod` | `lib/api-zod` | Orval-generated Zod schemas & TS types | `zod` |
| `@workspace/api-client-react` | `lib/api-client-react` | Orval-generated React Query hooks + `customFetch` | `@tanstack/react-query` |
| `@workspace/integrations-openai-ai-react` | `lib/integrations-openai-ai-react` | Audio/voice streaming React hooks (currently unused) | React peerDep |
| `@workspace/integrations-openai-ai-server` | `lib/integrations-openai-ai-server` | OpenAI image/batch/audio helpers (currently unused) | `openai ^6.27.0`, `p-limit`, `p-retry` |
| `@workspace/scripts` | `scripts` | Utility scripts (`src/hello.ts`) | `tsx` |

---

## 3. Existing API Contracts (`lib/api-spec/openapi.yaml`)

Current endpoints under `/api`:

- `GET /healthz` → `HealthStatus` (validated with `HealthCheckResponse` from `@workspace/api-zod`)
- `POST /evaluate-action` → `EthicalEvaluation` (evaluates scenario via OpenAI `gpt-5.2` when `AI_INTEGRATIONS_OPENAI_BASE_URL` and `AI_INTEGRATIONS_OPENAI_API_KEY` are set, or fallback heuristic)
- `POST /generate-scenario` → `GeneratedScenario` (returns 1 of 18 hardcoded scenario templates across 6 categories)
- `GET /history` → `HistoryResponse` (`limit`, `offset`, `decision` filter)
- `POST /feedback` → `FeedbackResponse` (`decisionId`, `userFeedback: approve|reject`, optional `comment`)
- `GET /system-status` → `SystemStatus` (DB aggregate counts, average score, `llmAvailable`, uptime)
- `GET /weights` & `PUT /weights` → `EthicalWeights` (`utilitarian`, `deontological`, `virtue`, `care`, `context`)
- `POST /override` → `EthicalEvaluation` (updates `decisionsTable` with `isOverridden`, `overrideDecision`, `overrideReason` and broadcasts `"decision_override"`)

---

## 4. Database Audit (`lib/db/`)

- **Active Driver:** `better-sqlite3` pointing to `lib/db/sqlite.db` (20,480 bytes), configured in `lib/db/src/index.ts` and `lib/db/drizzle.config.ts` (`dialect: "sqlite"`).
- **Mismatched Metadata/Deps:** `lib/db/package.json` includes `pg` and `@types/pg`, `artifacts/api-server/build.ts` allowlists `pg` and `connect-pg-simple`, and `replit.md`/`README.md` claim PostgreSQL.
- **Existing SQLite Tables:**
  - `decisions` (`id`, `scenario`, `ethical_score`, `decision`, `explanation`, `alternatives` JSON text, `framework_scores` JSON text, `is_overridden`, `override_decision`, `override_reason`, `timestamp`)
  - `feedback` (`id`, `decision_id` FK → `decisions.id`, `user_feedback`, `comment`, `timestamp`)
  - `ethical_weights` (`id`, `utilitarian`, `deontological`, `virtue`, `care`, `context`, `updated_at`)

---

## 5. Critical Bugs & Architectural Deficiencies Identified

1. **Random Noise & Naive Keyword Counting in Ethical Engine (`artifacts/api-server/src/lib/ethical-engine.ts`):**
   - `computeFallbackScores` counts `HARMFUL_KEYWORDS` and `POSITIVE_KEYWORDS` and adds `(Math.random() - 0.5) * 12` noise.
   - Single giant prompt for OpenAI (`evaluateWithOpenAI`), no separation between deterministic rules, LLM analysis, risk, fairness, or evidence validation.
2. **Static Timestamp Defaults in Drizzle (`lib/db/src/schema/decisions.ts`, `weights.ts`):**
   - `.default(new Date())` evaluates once at module load rather than per insert (`$defaultFn` / SQL default).
3. **Destructive Override Mutation (`artifacts/api-server/src/routes/governance.ts`):**
   - `POST /override` overwrites columns on `decisions` without an append-only audit event table or reviewer identity.
4. **History Filtering & Display Bugs:**
   - `artifacts/api-server/src/routes/history.ts` computes `total` across the unfiltered `decisions` table even when `?decision=` is set.
   - `artifacts/aece/src/pages/History.tsx` displays `item.decision` + `"MANUAL OVERRIDE"` badge without rendering `item.overrideDecision`.
5. **Context Discarded on Persistence (`artifacts/api-server/src/routes/evaluate.ts`):**
   - `context` is concatenated into `fullScenario` for scoring, then discarded when inserting `scenario.trim()`.
6. **WebSocket Event Mismatch (`artifacts/api-server/src/lib/websocket.ts` vs `artifacts/aece/src/hooks/use-websocket.ts`):**
   - Server emits `"decision_override"`; client only listens for `"new_decision"` and `"system_update"` (which server never emits), with no auth/workspace scoping.
7. **Missing Security, Auth, Validation, and Documentation Sync:**
   - No authentication, RBAC, workspace isolation, rate limiting, CSRF/security headers, or Zod validation on most Express routes.
   - `.gitignore` does not exclude `*.db` / `sqlite.db`.
   - `README.md` describes an unrelated `frontend/` + `backend/` + Bootstrap stack.
   - Strict env vars (`PORT`, `BASE_PATH`) throw on startup with no `.env.example`.
   - `artifacts/aece/src/pages/not-found.tsx` uses light-mode `bg-gray-50` styling inconsistent with the dark UI.
