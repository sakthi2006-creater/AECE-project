# AECE 2.0 — API Documentation (`/api/v1`)

All JSON responses follow a uniform envelope from `artifacts/api-server/src/middlewares/errorHandler.ts`:

- **Success:** `{ "ok": true, "data": <payload>, "meta": { "requestId": "...", "timestamp": "..." } }`
- **Error:** `{ "ok": false, "error": { "code": "...", "message": "...", "details"?: ... }, "meta": { "requestId": "...", "timestamp": "..." } }`

Protected endpoints require a valid `aece_session` HTTP-only cookie (or `Authorization: Bearer <token>`). Workspace-scoped routes resolve workspace membership from `:workspaceId` route parameter, `X-Workspace-Id` request header, or the active session's `activeWorkspaceId`, rejecting non-members with `403 WORKSPACE_FORBIDDEN`.

---

## 1. Health & System Telemetry

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/health/live` | Public | — | Liveness heartbeat (`status: "alive"`, `service: "aece-api"`, `uptimeSeconds`) |
| `GET /api/v1/health/ready` | Public | — | Database integrity + AI provider readiness (`200` if DB healthy, `503` otherwise) |
| `GET /api/v1/health/db` | Public | — | SQLite connection, integrity check, sanitized DB filename (`basename`), core row counts |
| `GET /api/v1/health/ai` | Public | — | Local-first AI provider status (`ollama` availability, locality, fallback reason) |
| `GET /api/v1/system/status` | Session-aware | Member | Scoped decision summary stats + DB/AI status + active division capabilities |

---

## 2. Authentication & Workspaces

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/auth/me` | Public (session-aware) | — | Returns `{ authenticated, setupRequired, user, activeWorkspaceId, workspaces }` |
| `POST /api/v1/auth/setup` | Public (empty users only) | — | Atomic initial-owner bootstrap (`403 SETUP_ALREADY_COMPLETED` once a user exists); rate-limited |
| `POST /api/v1/auth/register` | Public | — | Creates user + new isolated workspace with `"owner"` role; sets `aece_session` cookie |
| `POST /api/v1/auth/login` | Public | — | Authenticates credentials (`scrypt` + `timingSafeEqual`); rate-limited |
| `POST /api/v1/auth/logout` | Session-aware | — | Deletes session hash and clears `aece_session` cookie |
| `POST /api/v1/auth/switch-workspace` | Required | Member | Updates session `activeWorkspaceId` (`403 WORKSPACE_FORBIDDEN` if not a member) |
| `GET /api/v1/workspaces` | Required | Authenticated | Lists workspaces for current user |
| `POST /api/v1/workspaces` | Required | Authenticated | Creates new workspace with caller as `owner` + `WORKSPACE_CREATED` audit log |
| `PATCH /api/v1/workspaces/:workspaceId` | Required | `owner`, `administrator` | Updates workspace `name` / `description` |
| `GET /api/v1/workspaces/:workspaceId/members` | Required | All roles | Lists workspace members |
| `POST /api/v1/workspaces/:workspaceId/members` | Required | `owner`, `administrator` | Adds/updates member role (`owner` changes require `owner`; last `owner` protected) |
| `DELETE /api/v1/workspaces/:workspaceId/members/:memberId` | Required | `owner`, `administrator` | Removes non-sole-owner member (`owner` removal requires `owner`) |
| `GET /api/v1/projects` | Required | All roles | Lists workspace projects |
| `POST /api/v1/projects` | Required | `owner`, `administrator`, `analyst` | Creates workspace project + audit log |

---

## 3. AI System Registry, Models & Datasets

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/ai-systems` | Required | All roles | Lists AI systems in workspace |
| `GET /api/v1/ai-systems/:id` | Required | All roles | Fetches AI system detail (`404` if missing or outside workspace) |
| `POST /api/v1/ai-systems` | Required | `owner`, `administrator`, `analyst` | Registers AI system; validates `projectId` ownership and `http(s)://` `documentationUrl` |
| `PATCH /api/v1/ai-systems/:id` | Required | `owner`, `administrator`, `analyst` | Updates classification/status/metadata; logs `AI_SYSTEM_UPDATED` |
| `DELETE /api/v1/ai-systems/:id` | Required | `owner`, `administrator` | Deletes AI system; logs `AI_SYSTEM_DELETED` |
| `GET /api/v1/models` | Required | All roles | Lists registered model metadata in workspace |
| `POST /api/v1/models` | Required | `owner`, `administrator`, `analyst` | Registers model; verifies `aiSystemId` belongs to workspace |
| `GET /api/v1/datasets` | Required | All roles | Lists dataset metadata schemas in workspace |
| `POST /api/v1/datasets` | Required | `owner`, `administrator`, `analyst` | Registers dataset schema metadata; verifies `projectId` belongs to workspace |

---

## 4. Cognition Lab, Decisions & Governance

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/analyses` | Required | All roles | Paginated Cognition analyses (`limit`, `offset`) |
| `GET /api/v1/analyses/:id` | Required | All roles | Detailed analysis with 5 framework outputs, evidence, alerts, conflicts, reviews |
| `POST /api/v1/analyses` | Required | `owner`, `administrator`, `analyst` | Executes 5-framework deterministic evaluation (+ optional Ollama reflection) & saves |
| `POST /api/v1/analyses/:id/review` | Required | `owner`, `administrator`, `reviewer` | Records human review/override (`stance`, optional `verdict`, mandatory `reason`) |
| `GET /api/v1/decisions` | Required | All roles | Paginated legacy/summary decisions (`limit`, `offset`, `decision`) |
| `GET /api/v1/decisions/:id` | Required | All roles | Decision detail + persisted feedback records |
| `GET /api/v1/decisions/:id/feedback` | Required | All roles | Lists feedback entries for decision |
| `POST /api/v1/decisions/:id/feedback` | Required | `owner`, `administrator`, `reviewer`, `analyst` | Submits human review feedback (`approve`/`reject`, `comment`) |
| `POST /api/v1/governance/override` | Required | `owner`, `administrator`, `reviewer` | Overrides legacy decision with mandatory `reason`; emits `DECISION_OVERRIDDEN` |
| `GET /api/v1/weights` | Required | All roles | Retrieves active workspace normative framework weights |
| `PUT /api/v1/weights` | Required | `owner`, `administrator` | Updates workspace weights (`0..1` per framework); emits `WEIGHTS_UPDATED` |
| `POST /api/v1/scenarios/generate` | Required | All roles | Generates sample decision scenario template |

---

## 5. Fairness Lab & Risk Intelligence

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/fairness/evaluations` | Required | All roles | Lists saved derived fairness evaluations |
| `GET /api/v1/fairness/evaluations/:id` | Required | All roles | Retrieves detailed fairness evaluation record |
| `POST /api/v1/fairness/evaluations` | Required | `owner`, `administrator`, `analyst` | Saves derived fairness evaluation after server-side DP/DI math verification |
| `DELETE /api/v1/fairness/evaluations/:id` | Required | `owner`, `administrator` | Deletes fairness evaluation + audit log |
| `GET /api/v1/risks` | Required | All roles | Lists workspace risks with inherent/residual scores & severity |
| `GET /api/v1/risks/:id` | Required | All roles | Fetches risk detail + change history |
| `POST /api/v1/risks` | Required | `owner`, `administrator`, `analyst` | Creates risk (`1–5` bounds, `SEVERE_LOW_PROBABILITY` tail elevation) |
| `PATCH /api/v1/risks/:id` | Required | `owner`, `administrator`, `analyst` | Updates risk mitigation/status/scores; appends history & audit log |
| `DELETE /api/v1/risks/:id` | Required | `owner`, `administrator` | Deletes risk + `RISK_DELETED` audit event |

---

## 6. Simulation Lab & Research Workbench

| Method & Path | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/simulations` | Required | All roles | Lists simulation scenarios |
| `POST /api/v1/simulations` | Required | `owner`, `administrator`, `analyst` | Creates simulation scenario with perspectives & variations |
| `GET /api/v1/simulations/:id` | Required | All roles | Retrieves simulation scenario |
| `POST /api/v1/simulations/:id/execute` | Required | `owner`, `administrator`, `analyst` | Executes `aece-sim-v1.0` deterministically & persists runs, variants, events |
| `GET /api/v1/simulations/:id/results` | Required | All roles | Retrieves scenario & persisted execution runs |
| `GET /api/v1/experiments` | Required | All roles | Lists research experiments |
| `POST /api/v1/experiments` | Required | `owner`, `administrator`, `analyst` | Creates research experiment (`projectId` ownership verified) |
| `GET /api/v1/experiments/:id` | Required | All roles | Fetches experiment definition |
| `PATCH /api/v1/experiments/:id` | Required | `owner`, `administrator`, `analyst` | Updates experiment metadata/variations |
| `POST /api/v1/experiments/:id/execute` | Required | `owner`, `administrator`, `analyst` | Executes `aece-research-v1.0`, computes SHA-256 `repeatabilityHash`, persists cases |
| `GET /api/v1/experiments/:id/runs` | Required | All roles | Lists execution runs |
| `GET /api/v1/experiments/:id/results` | Required | All roles | Fetches experiment + detailed case runs |

---

## 7. Audit Trail, Reports & WebSocket

| Method / Channel | Auth | Roles | Purpose |
|---|---|---|---|
| `GET /api/v1/audit` | Required | All roles | Lists workspace audit events (`limit`, `offset`, `resourceType`) |
| `GET /api/v1/audit/verify` | Required | All roles | Recomputes SHA-256 hash chain across workspace audit records (`valid`, `chainedCount`, `brokenEventId`) |
| `GET /api/v1/reports/bundle` | Required | All roles | Returns real aggregated workspace bundle across decisions, analyses, fairness, risks, simulations, experiments, audit verification |
| `WS /ws` | Session cookie/bearer | Member | Authenticated workspace-scoped live updates (rejects unauthenticated sockets with close code `1008`) |
