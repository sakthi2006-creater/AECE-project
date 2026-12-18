# AECE 2.0 — One-Time SQLite-to-PostgreSQL Import Guide

`lib/db/src/sqlite-importer.ts` and `scripts/src/import-sqlite-to-pg.ts` provide a safe, explicit one-time migration utility from an existing SQLite database into PostgreSQL.

---

## Safety Guarantees

1. **Explicit Source Required:** `--source <path>` must be supplied manually; never auto-runs on server boot.
2. **Read-Only Source:** Opens SQLite with `{ readonly: true, fileMustExist: true }`; never modifies or deletes the SQLite file.
3. **Dry-Run Default:** Reads source tables and checks target emptiness without writing until `--confirm` is passed.
4. **Empty Target Guard:** Aborts immediately if any destination PostgreSQL table already contains rows.
5. **Relational & Integrity Preservation:** Imports all 30 tables in foreign-key-safe order, preserves explicit `id` values, converts SQLite booleans (`0`/`1`) and Unix timestamps cleanly, resets all PostgreSQL `serial` sequences via `setval(pg_get_serial_sequence(...))`, checks per-table row counts, and verifies every workspace's SHA-256 `audit_events` hash chain after import.

---

## Step 1 — Dry Run (No Writes)

Test against local PGlite or your Neon `DATABASE_URL`:

```powershell
Set-Location "D:\real project\AECE-project-main\AECE-project-main"
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"
pnpm --filter @workspace/scripts exec tsx ./src/import-sqlite-to-pg.ts --source ".\lib\db\sqlite.db"
```

Review the JSON report (`totalSourceRows`, per-table `sourceRows`, `dryRun: true`).

---

## Step 2 — Confirmed Import (Clean Empty PostgreSQL Target Only)

```powershell
pnpm --filter @workspace/scripts exec tsx ./src/import-sqlite-to-pg.ts --source ".\lib\db\sqlite.db" --confirm
```

Verify in the JSON output:
- `"dryRun": false`
- Every table has `"matched": true`
- `"auditIntegrityVerified": true`

If your Neon database starts fresh with no prior records to preserve, skip this utility and simply let AECE run Initial Owner Setup (`POST /api/v1/auth/setup`) on first boot.
