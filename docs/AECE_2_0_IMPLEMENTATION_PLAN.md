# AECE 2.0 — Complete Reconstruction Implementation Plan

## Target Architecture Overview

1. **Frontend (`artifacts/aece`):** React 19 + TypeScript + Vite 7 + Tailwind CSS v4 dark-first research/governance design system (midnight charcoal `#0B0F17`, deep navy surfaces `#111827`, cyan `#06B6D4` primary, blue `#3B82F6` secondary, subtle violet `#8B5CF6` highlights), public Landing Page, collapsible Navigation Shell, Command Center, and all six intelligence divisions + supporting modules.
2. **Backend API (`artifacts/api-server`):** Express 5 under `/api/v1` (with compatibility shims if needed), modular route/service architecture, auth/RBAC/workspace isolation, rate limiting, security headers, async job orchestration, authenticated WebSockets, and typed HTTP client to Python AI Engine.
3. **Python AI Engine (`services/ai-engine/app/`):** FastAPI service with internal auth, typed Pydantic schemas, Ollama-first local LLM adapter + optional cloud provider adapter, deterministic rule-based ethical engine (no `Math.random()`), 5 independent framework evaluators, Fairlearn/statistical fairness module, methodology-backed 9-category risk calculator, SHAP/LIME-capable explainability adapter, and controlled multi-agent simulation orchestrator.
4. **Database (`lib/db`):** PostgreSQL + Drizzle ORM (`drizzle-orm/node-postgres` + `pg`), 31 normalized tables, SQLite backup & verified data migration script (`scripts/migrate-sqlite-to-pg.ts`).
5. **Contracts (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`):** Expanded OpenAPI 3.1.0 spec + regenerated Zod schemas and React Query hooks via Orval.

---

## Phased Execution Roadmap

- **Phase 0 (Completed Audit / Blocked on CLI Backup):** Repository audit, bug catalog, implementation plan (`docs/PHASE_0_AUDIT.md`, `docs/AECE_2_0_IMPLEMENTATION_PLAN.md`). *Pending before DB edits:* verified binary backup of `lib/db/sqlite.db` and `git init`/checkpoint.
- **Phase 1 — Foundation & Design System:** `.env.example`, `.gitignore` (`*.db`, `.venv`, `.env`), AECE 2.0 design tokens (`artifacts/aece/src/index.css`), shared UI primitives (replacing `CyberCard`/`NeonButton` with refined surface cards, accessible buttons, gauges, data tables, reduced-motion support).
- **Phase 2 — Frontend Shell, Landing Page & Command Center:** Public landing page (`/`), auth routes, collapsible sidebar + mobile drawer + breadcrumbs + workspace selector + system status indicator (`/app/*`), Command Center overview.
- **Phase 3 — PostgreSQL Schema & SQLite Migration:** 31 normalized PostgreSQL tables in `lib/db/src/schema/`, `drizzle.config.ts` (`postgresql`), SQL migration files, `scripts/migrate-sqlite-to-pg.ts` (reads backed-up `sqlite.db`, migrates decisions/feedback/weights, verifies row counts and timestamps).
- **Phase 4 — Auth, Workspaces, Projects & AI Registry:** Session/JWT auth, Argon2/scrypt password hashing, RBAC, workspace isolation, CRUD for Organizations, Workspaces, Projects, AI Systems, Models (local Ollama health probe + optional cloud), and Datasets.
- **Phase 5 — Python FastAPI AI Service (`services/ai-engine`):** `main.py`, internal service-token middleware, provider abstraction (`OllamaProvider`, optional `OpenAICompatibleProvider`, `UnavailableProvider` honest status), health/readiness endpoints, Pytest suite.
- **Phase 6 — Cognition Lab & 5 Ethical Frameworks:** Input validation, context/stakeholder/principle mapping, 5 independent modules (Utilitarian, Deontological, Virtue, Care, Contextual), honest stage-by-stage progress via WebSocket/SSE, separated rule-based vs LLM-assisted provenance, insufficient-evidence handling.
- **Phase 7 — Risk Intelligence & Explainability Lab:** 9-category risk assessment (likelihood, impact, severity, residual risk, versioned thresholds, heatmap/matrix), Explainability Lab (reasoning graph, evidence explorer, counterfactuals, gated SHAP/LIME adapter when compatible model + data exist).
- **Phase 8 — Fairness Lab & Dataset Auditing:** Safe CSV upload (size/MIME limits, never executed, immutable source), profiling, missing/duplicate checks, configurable target/prediction/protected attributes, Demographic Parity / Equal Opportunity / Equalized Odds / Selection Rate / FPR / FNR, before/after mitigation comparison.
- **Phase 9 — Multi-Agent Simulation Lab:** Modular constrained agent roles (Stakeholder, Expert, Ethical Reviewer, Safety Analyst, Policy Reviewer, Coordinator), reproducible seeds/configs, scenario templates (autonomous vehicles, medical triage, privacy, robotics, environment).
- **Phase 10 — Governance Center:** Review queue (approve, reject, request evidence), manual override preserving original assessment, mandatory override reason, versioned policies, append-only `audit_events` log.
- **Phase 11 — Research Workbench, Reports & Audit:** Experiments (hypothesis, baseline, framework weight comparisons, reproducibility metadata), searchable/filterable reports with PDF & CSV export, methodology & provenance fields.
- **Phase 12 — OpenAPI, Codegen, Testing & Security Hardening:** Update `lib/api-spec/openapi.yaml`, regenerate `api-zod` & `api-client-react`, Vitest + RTL tests, Express integration tests, Pytest suite, security tests (cross-workspace isolation, oversized uploads, injection/rate-limiting).
- **Phase 13 — Docker, Docs & Final Verification:** `Dockerfile`s, `docker-compose.yml` (PostgreSQL, Python AI engine, API server, Frontend), updated `README.md`, architecture/methodology/DB/API/security docs, full `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` + `pytest`.
