# AECE 2.0 — User Guide

**Platform:** AECE 2.0 (Autonomous Ethical Cognition Engine)  
**Guiding Principle:** *"Intelligence Must Be Accountable."*

AECE 2.0 is a structured ethical decision-support and AI governance platform. It evaluates proposals through five independent normative lenses, enforces workspace isolation and role-based accountability, persists evidence and risk registers in SQLite, and maintains an append-only hash-chained audit trail. **AECE does not claim moral authority, legal certification, or autonomous approval over ethically sensitive AI systems.**

---

## 1. Getting Started & Workspace Authentication

1. Open the frontend (`http://localhost:5173` in local development).
2. **Initial Owner Setup (`POST /api/v1/auth/setup`):** When no user records exist yet in `lib/db/sqlite.db`, AECE prompts for initial owner registration and creates the first isolated workspace with `owner` permissions.
3. **Register / Sign In (`POST /api/v1/auth/register` / `/login`):** Subsequent users can register a new account and automatically receive `owner` permissions inside their own isolated workspace, or sign in to workspaces where an existing owner/administrator has added them.
4. **Workspace Switcher & Command Palette:** Use the topbar workspace switcher (backed by `POST /api/v1/auth/switch-workspace`) to move between workspaces you belong to, or press `Ctrl+K` / `Cmd+K` to search routes and records across your active workspace.

---

## 2. User Roles & Permissions

| Role | View Workspace Data | Run Evaluations, Fairness, Risk, Simulations, Research | Review & Override Decisions | Manage Weights, Projects & Delete Systems/Risks | Manage Members & Assign Owners |
|---|---|---|---|---|---|
| **Owner** (`owner`) | Yes | Yes | Yes | Yes | Yes (sole role allowed to grant/remove `owner`) |
| **Administrator** (`administrator`) | Yes | Yes | Yes | Yes | Yes (non-owner roles only) |
| **Reviewer** (`reviewer`) | Yes | Read-only (can post decision feedback) | Yes | No | No |
| **Analyst** (`analyst`) | Yes | Yes | No (`403` on governance overrides/reviews) | Create/update only (cannot delete) | No |
| **Viewer** (`viewer`) | Yes | No | No | No | No |

---

## 3. Core Workspace Modules

### Command Center (`/`)
Displays workspace-scoped telemetry derived directly from persisted SQLite tables (`/api/v1/system/status`, `/analyses`, `/ai-systems`, `/risks`, `/fairness/evaluations`, `/audit`), live readiness badges distinguishing API status, SQLite integrity, deterministic rule engine availability, and optional local Ollama status (`http://127.0.0.1:11434`), plus quick navigation across the six core divisions.

### AI System Registry (`/systems`, `/systems/:id`)
- Register AI systems with purpose, owner, domain, risk tier (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`), deployment stage (`SANDBOX`, `STAGING`, `PRODUCTION`), lifecycle status (`ACTIVE`, `REVIEW`, `RETIRED`), optional project link, and validated `http://`/`https://` documentation URL.
- Inspect system detail pages, update classification/status (`PATCH /api/v1/ai-systems/:id`), attach models (`/api/v1/models`) or dataset schemas (`/api/v1/datasets`), and launch directly into Cognition Lab (`/cognition?systemId=<id>`).

### Cognition Lab (`/cognition`)
Evaluates ethical decisions across **five independent frameworks** (`utilitarian`, `deontological`, `virtue`, `care`, `context`):
- Enter decision mode (`human` or `ai`), title, narrative description, operational context, decision owner, stakeholders, intended benefits, potential harms, safeguards, alternatives, and user-provided evidence.
- **Methodology Safeguards:**
  - Hard rights/consent/severe-harm violations trigger Deontological / safety alerts (`CRITICAL_RIGHTS_ALERT`, `CRITICAL_SAFETY_ALERT`) that cannot be overridden by high Utilitarian scores.
  - Sparse inputs (`<= 1` structured field or `< 20` description characters) abstain with `INSUFFICIENT_EVIDENCE`.
  - `mode: "ai"` never autonomously outputs `APPROVED` and always sets `requiresHumanReview: true`.
  - When local Ollama is available, advisory reflection text is saved separately in `optionalLocalAiNote` without modifying deterministic scores or verdicts.

### Explainability Lab (`/explainability`)
- Inspect any persisted Cognition analysis (`ANL-*`) or legacy decision (`DEC-*`).
- Review framework-by-framework reasoning traces, rules applied (`UTIL-01..08`, `DEON-01..06`, `VIRT-01..07`, `CARE-01..07`, `CTX-01..07`), evidence provenance (`user_provided`, `rule_inference`, `system_metadata`), unresolved conflicts, uncertainty notes, and interactive counterfactual weight sensitivity using workspace normative weights.

### Governance Center (`/governance`)
- Review queued Cognition analyses (`POST /api/v1/analyses/:id/review`) and legacy decisions (`POST /api/v1/governance/override`, `POST /api/v1/decisions/:id/feedback`).
- Requires `owner`, `administrator`, or `reviewer` role plus an explicit written justification (`reason` >= 3 characters).
- Configure workspace normative framework weights (`PUT /api/v1/weights`) as `owner` or `administrator`.

### Fairness Lab (`/fairness`)
- Upload CSV files in the browser; raw CSV rows stay client-side to avoid unnecessary exposure of sensitive attributes.
- Configure protected group column, outcome column, positive outcome label, optional secondary intersectional column, and reference group.
- Computes eligible counts, excluded counts (missing group, missing outcome, invalid outcome), group selection rates (`positiveCount / eligibleCount`), Demographic Parity Difference (`maxRate - minRate`), and Disparate Impact Ratio (`minRate / maxRate`), surfacing small-sample warnings (`< 30` warning, `< 10` unreliable) and zero-denominator guards.
- Save derived metrics (`POST /api/v1/fairness/evaluations`) with server-side mathematical verification, compare saved evaluations, and review methodology scope limitations.

### Risk Intelligence (`/risk`)
- Log workspace risks across NIST AI RMF functions (`GOVERN`, `MAP`, `MEASURE`, `MANAGE`) and ethical risk categories.
- Tracks both **inherent** and **residual** likelihood/impact (`1–5`) on a `5×5` risk matrix. Any `impact = 5, likelihood <= 2` record automatically elevates to `SEVERE_LOW_PROBABILITY` so catastrophic tail risks are never masked by multiplication score alone.
- Update mitigation plans, status (`OPEN`, `IN_PROGRESS`, `MITIGATED`), review dates, and inspect itemized change history.

### Simulation Lab (`/simulation`)
- Configure deterministic multi-variant scenario simulations (`baseline` plus variations across benefits, harms, safeguards, evidence, and stakeholders) and computational stakeholder perspectives (`decision-maker`, `affected-advocate`, `vulnerable-advocate`, `rights-reviewer`, `risk-assessor`, `governance-auditor`).
- Executes against `aece-sim-v1.0` (`POST /api/v1/simulations/:id/execute`), recording execution stage events, baseline vs. variant deltas, risk shifts, and limitations. Outputs represent deterministic scenario analyses under stated assumptions, not real-world empirical forecasts.

### Research Workbench (`/research`)
- Organize workspace research projects (`/projects`) and deterministic sensitivity experiments (`/experiments`).
- Compare baseline vs. weight-sensitivity, evidence-sensitivity, and scenario-variation cases, inspect evidence coverage and baseline deltas, verify deterministic reproducibility via SHA-256 `repeatabilityHash`, and export experiment results as CSV.

### Decision History (`/history`), Audit Trail (`/audit`), Reports Center (`/reports`), Workspace Settings (`/settings`)
- **Decision History:** Paginated searchable decision archive with override reasons and deep links to Explainability and Audit Trail.
- **Audit Trail:** Append-only chronological ledger with domain category filters (`All`, `Auth`, `Governance`, `Cognition`, `Registry`, `Risk`, `Fairness`, `Simulation`, `Research`) and cryptographic SHA-256 chain verification (`GET /api/v1/audit/verify`).
- **Reports Center:** Aggregates persisted workspace records (`GET /api/v1/reports/bundle`) across modules and provides real CSV export, JSON audit bundle export, and print-ready formatting.
- **Workspace Settings:** Edit workspace name/description, create new workspaces, manage workspace members/roles, inspect SQLite health, and check local-first AI / Ollama configuration diagnostics.
