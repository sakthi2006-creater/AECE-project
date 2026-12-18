# AECE 2.0 — Render Single-Service Production Deployment Guide

AECE 2.0 is configured to deploy on **Render** as a **single Node.js Web Service** serving both the compiled Vite React frontend (`artifacts/aece/dist/public`) and the Express 5 + WebSocket backend (`artifacts/api-server/dist/index.cjs`) from the same origin.

Same-origin hosting ensures HTTP-only authentication cookies (`SameSite=Lax; Secure`), `/api/v1/*` requests, and `/ws` WebSocket upgrades function cleanly without cross-origin complexity.

---

## 1. Render Service Configuration

Create **one** **Web Service** linked to `https://github.com/sakthi2006-creater/AECE-project` (`main` branch):

| Setting | Value |
|---|---|
| **Runtime** | `Node` (Node.js 20 LTS or newer) |
| **Region** | Choose region nearest your users |
| **Root Directory** | `.` (repository root) |
| **Instance Type** | Single instance (`1` instance only — SQLite WAL is single-host local storage) |
| **Build Command** | `pnpm install --frozen-lockfile && pnpm run build` |
| **Start Command** | `node artifacts/api-server/dist/index.cjs` |
| **Health Check Path** | `/api/v1/health/live` |

> **Important:** Do **not** scale horizontally across multiple instances while using SQLite on a single Persistent Disk.

---

## 2. Persistent Disk Mount (SQLite)

Attach a Render **Persistent Disk** to the Web Service before launching:

| Disk Setting | Value |
|---|---|
| **Mount Path** | `/var/data` |
| **Recommended Size** | `1 GB`+ SSD (grow as needed) |
| **Target DB File** | `/var/data/aece.sqlite` (via `SQLITE_DB_PATH`) |

AECE automatically initializes parent directories if absent and runs additive SQL migrations (`lib/db/migrations/0001`–`0005`) on startup without overwriting or resetting existing data.

---

## 3. Required Environment Variables

Configure these in the Render service **Environment** tab:

| Variable | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables `Secure` session cookies, HSTS, `trust proxy`, and production SPA cache headers |
| `NPM_CONFIG_PRODUCTION` | `false` | **Critical:** prevents `pnpm install` from skipping `devDependencies` (`vite`, `typescript`, `tsx`, `esbuild`) during the Render build command when `NODE_ENV=production` is set |
| `CORS_ORIGIN` | `https://<your-service>.onrender.com` | Must match your public Render URL (never `*`; backend also falls back to Render's `RENDER_EXTERNAL_URL` if omitted) |
| `SQLITE_DB_PATH` | `/var/data/aece.sqlite` | Stores SQLite + WAL files on Render Persistent Disk |
| `AI_PROVIDER` | `disabled` | Runs AECE's deterministic 5-framework cognition engine cleanly with zero external AI calls |
| `CLOUD_AI_ENABLED` | `false` | Keeps AECE local-first / deterministic unless explicitly changed |
| `LOG_LEVEL` | `info` | Structured Pino logs (`info` or `warn`) |

> Render injects `PORT` automatically at runtime; the server binds explicitly to `0.0.0.0:$PORT`. Never hardcode `PORT=5173` on the Render Web Service.

---

## 4. Health Checks & Verification

1. **Liveness Probe (Render Health Check Path):**  
   `GET https://<your-service>.onrender.com/api/v1/health/live`  
   Returns `200 OK` JSON (`{ "ok": true, "data": { "status": "alive", "service": "aece-api" } }`).
2. **Readiness & SQLite Integrity Check:**  
   `GET https://<your-service>.onrender.com/api/v1/health/ready`  
   Verifies SQLite connection + `PRAGMA integrity_check` (`database.integrityOk: true`) and reports `aiProvider.provider: "disabled"`, `mode: "rule-based-fallback"`.
3. **First-Boot Initial Owner Setup:**  
   Visit `https://<your-service>.onrender.com/` once deployed. If `/var/data/aece.sqlite` has no users yet, AECE prompts for Initial Owner bootstrap (`POST /api/v1/auth/setup`), creating the primary workspace with `owner` permissions.

---

## 5. Local Verification of Single-Service Production Mode

You can test the exact Render production runtime locally in PowerShell before pushing:

```powershell
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm run typecheck
pnpm run test
pnpm run build

# Start single-service production server locally (serves built frontend + API + /ws on port 10000)
Remove-Item Env:PORT -ErrorAction SilentlyContinue
$env:NODE_ENV = "production"
$env:PORT = "10000"
$env:CORS_ORIGIN = "http://localhost:10000"
$env:SQLITE_DB_PATH = "D:\real project\aece-render-local-test.sqlite"
$env:AI_PROVIDER = "disabled"
node artifacts/api-server/dist/index.cjs
```

Then verify in a second terminal or browser at `http://localhost:10000`:
- `http://localhost:10000/` (built SPA HTML)
- `http://localhost:10000/cognition` (SPA client-route fallback returns `index.html`)
- `http://localhost:10000/api/v1/health/ready` (JSON `200`, `aiProvider.provider: "disabled"`)
- `http://localhost:10000/api/v1/does-not-exist` (JSON `404`, not HTML)

---

## 6. Deployment & Safe Rollback Procedure

### Deploying Updates
1. Verify locally: `pnpm run typecheck`, `pnpm run test`, `pnpm run build`, and `git diff --check`.
2. Push verified commits to `main` on `https://github.com/sakthi2006-creater/AECE-project`.
3. Render triggers `pnpm install --frozen-lockfile && pnpm run build`, verifies `artifacts/aece/dist/public/index.html` and `artifacts/api-server/dist/index.cjs` exist, starts `node artifacts/api-server/dist/index.cjs`, and probes `/api/v1/health/live` before shifting traffic.

### Safe Rollback Procedure
- **Application Code Rollback:** In Render Dashboard → **Events / Deploys**, select the last known good deploy and click **Rollback to this deploy** (or revert the commit on `main` and push). Because AECE migrations in `lib/db/migrations/` are strictly **additive** (`aece_schema_migrations`), rolling back recent code changes does not drop existing SQLite data.
- **SQLite Backup / Restore:** Before major schema changes, take a copy of `/var/data/aece.sqlite` (plus `-wal`/`-shm` when stopped, or via Render Disk Snapshots in the Persistent Disk tab). To restore, suspend incoming traffic / deploy maintenance, restore the Render Persistent Disk snapshot for `/var/data`, and redeploy the matching release commit.
