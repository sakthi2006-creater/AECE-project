# AECE 2.0 — Neon Free PostgreSQL Setup Guide

## 1. Create a Free Neon Project

1. Sign in to [Neon Console](https://console.neon.tech/) (Free tier, `$0/month`).
2. Click **Create Project**:
   - Name: `aece-production`
   - PostgreSQL Version: `16` or `17`
   - Region: Select the same region as your Render Web Service (e.g., `AWS US East (Ohio)` / `Oregon` / `Frankfurt`) to minimize latency.

---

## 2. Obtain the Pooled Connection String

1. Open your Neon project → **Connection Details**.
2. Toggle **Connection pooling: ON** (uses Neon's PgBouncer `-pooler` endpoint, ideal for serverless/small Node pools on Render Free).
3. Copy the URI — it looks like:
   ```text
   postgresql://neondb_owner:PASSWORD@ep-example-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
4. Never commit this URL to Git or paste it into `.env.example`. Set it strictly inside Render's **Environment Variables** (`DATABASE_URL`).

---

## 3. Pool Sizing & Free-Tier Behavior

- `lib/db/src/index.ts` configures `pg.Pool` with `max: 5` (`PG_POOL_MAX`, configurable `1`–`20`), `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`, and strict verified TLS (`ssl: { rejectUnauthorized: true }`).
- Neon Free suspends compute after ~5 minutes of inactivity; the first request after idle wake takes ~1–2 seconds. An idle pool error listener prevents unhandled rejections on scale-to-zero reconnects.
- Keep `DATABASE_URL` pointed at the `-pooler` host for Render runtime. (If importing data via `scripts/src/import-sqlite-to-pg.ts` from your machine, either the pooled or direct connection URI works.)
