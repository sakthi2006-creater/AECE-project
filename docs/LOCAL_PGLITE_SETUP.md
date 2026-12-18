# AECE 2.0 — Local PGlite Development & Testing Guide

AECE 2.0 uses **`@electric-sql/pglite`** locally so you get real PostgreSQL queries, PL/pgSQL triggers, and migrations with **$0 cloud setup**.

---

## 1. Install Dependencies (First Time After Migration)

```powershell
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
pnpm install
```

---

## 2. Run Locally with Persistent PGlite

When `DATABASE_URL` is unset in `development`, `createDatabaseConnection()` automatically initializes persistent PGlite storage at `lib/db/pglite-data` (overridable via `PGLITE_DATA_DIR`) and runs `lib/db/migrations-pg/*.sql`.

```powershell
# Terminal 1 — API Server (http://localhost:3001)
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
Remove-Item Env:PORT -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
$env:NODE_ENV = "development"
$env:PORT = "3001"
$env:CORS_ORIGIN = "http://localhost:5173,http://127.0.0.1:5173"
$env:AI_PROVIDER = "disabled"
pnpm --filter @workspace/api-server run dev

# Terminal 2 — Vite Frontend (http://localhost:5173)
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm --filter @workspace/aece run dev
```

---

## 3. Run Automated Tests (Isolated In-Memory PGlite)

All API server tests create isolated `:memory:` (or temporary directory) PGlite instances and never connect to Neon production:

```powershell
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm run typecheck
pnpm run test
pnpm run build
```
