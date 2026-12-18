# AECE 2.0 — Zero-Cost Render Free + Neon Deployment Guide

**Target Architecture:** `$0/month` single Node.js Web Service on **Render Free** + **Neon Free** PostgreSQL (no paid Render Persistent Disk required).

---

## 1. Prerequisites

- GitHub repository `https://github.com/sakthi2006-creater/AECE-project` (`main` branch)
- Neon Free PostgreSQL project with pooled `DATABASE_URL` (see [NEON_SETUP.md](./NEON_SETUP.md))

---

## 2. Render Free Web Service Settings

Create **one** **Web Service** in Render Dashboard:

| Setting | Value |
|---|---|
| **Plan** | `Free` (`$0/month`) |
| **Runtime** | `Node` (Node.js `24` via `.nvmrc` / `NODE_VERSION` or Render Node 24 runtime) |
| **Root Directory** | `.` |
| **Build Command** | `pnpm install --frozen-lockfile && pnpm run build` |
| **Start Command** | `node artifacts/api-server/dist/index.cjs` |
| **Health Check Path** | `/api/v1/health/live` |
| **Persistent Disk** | **None** (all persistent state lives in Neon PostgreSQL) |

---

## 3. Environment Variables (Render Dashboard)

| Key | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables `Secure` cookies, HSTS, `trust proxy`, strict `DATABASE_URL` enforcement |
| `NPM_CONFIG_PRODUCTION` | `false` | Keeps `devDependencies` (`vite`, `typescript`, `tsx`, `esbuild`) available during Render's build |
| `NODE_VERSION` | `24` | Selects Node.js 24 LTS on Render |
| `DATABASE_URL` | `postgresql://...pooler...neon.tech/neondb?sslmode=require` | Neon pooled URI; never commit to Git |
| `PG_POOL_MAX` | `5` | Small connection pool appropriate for Render Free + Neon Free |
| `CORS_ORIGIN` | `https://<your-service>.onrender.com` | Same-origin browser URL (fallback `RENDER_EXTERNAL_URL` also supported) |
| `AI_PROVIDER` | `disabled` | Runs deterministic 5-framework cognition with zero external AI calls |
| `CLOUD_AI_ENABLED` | `false` | Keeps cloud LLM disabled |
| `LOG_LEVEL` | `info` | Structured Pino logs |

---

## 4. Free-Tier Behavior, Backups & Recovery

- **Render Free Spin-Down:** Render Free web services spin down after 15 minutes of inactivity and wake in ~30–50 seconds on HTTP requests.
- **Neon Free Scale-to-Zero & Limits:** Neon Free suspends idle compute after ~5 minutes and provides 0.5 GB storage + generous compute hours per month. Neon provides built-in Point-in-Time Restore / branching for backups (`pg_dump "$DATABASE_URL" > backup.sql` works anytime for local snapshots).
- **Migrations on Boot:** Every deploy runs `runAdditiveMigrations()` atomically inside transactions against Neon before opening HTTP traffic.
- **Rollback:** Roll back to any previous Render deploy cleanly in Render Dashboard → **Events / Deploys**; additive migrations preserve existing tables and rows.
- **First-Boot Setup:** Navigate to `https://<your-service>.onrender.com/` to complete Initial Owner registration (`POST /api/v1/auth/setup`), unless you pre-imported existing SQLite records via [SQLITE_TO_POSTGRES_IMPORT.md](./SQLITE_TO_POSTGRES_IMPORT.md).
