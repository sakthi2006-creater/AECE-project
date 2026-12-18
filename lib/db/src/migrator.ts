import fs from "node:fs";
import path from "node:path";
import { resolvePgMigrationsDir } from "./paths.js";

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

export interface MigrationStatus {
  migrationsOk: boolean;
  expected: string[];
  applied: string[];
  pending: string[];
}

export interface SqlExecutor {
  query: <T extends Record<string, unknown> = Record<string, unknown>>(
    sqlText: string,
    params?: unknown[],
  ) => Promise<T[]>;
  executeInTransaction: (fn: (execScript: (sqlText: string) => Promise<void>, runQuery: <T extends Record<string, unknown>>(sqlText: string, params?: unknown[]) => Promise<T[]>) => Promise<void>) => Promise<void>;
}

export function resolveDefaultMigrationsDir(): string {
  return resolvePgMigrationsDir();
}

export function listMigrationFiles(migrationsDir: string = resolveDefaultMigrationsDir()): string[] {
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`PostgreSQL migrations directory does not exist: ${migrationsDir}`);
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  if (files.length === 0) {
    throw new Error(`No PostgreSQL .sql migration files found in: ${migrationsDir}`);
  }

  return files;
}

/**
 * Applies additive PostgreSQL migrations in lexical order inside per-file transactions.
 * Preserves existing data; fails fast if any migration statement errors.
 */
export async function runAdditiveMigrations(
  target: SqlExecutor | { executor: SqlExecutor },
  migrationsDir: string = resolveDefaultMigrationsDir(),
): Promise<MigrationResult> {
  const executor = "executor" in target ? target.executor : target;
  const files = listMigrationFiles(migrationsDir);

  await executor.executeInTransaction(async (execScript) => {
    await execScript(`
      CREATE TABLE IF NOT EXISTS "aece_schema_migrations" (
        "id" SERIAL PRIMARY KEY NOT NULL,
        "name" TEXT NOT NULL UNIQUE,
        "applied_at" TIMESTAMPTZ DEFAULT NOW() NOT NULL
      );
    `);
  });

  const existingRows = await executor.query<{ name: string }>(
    'SELECT "name" FROM "aece_schema_migrations"',
  );
  const appliedSet = new Set(existingRows.map((r) => r.name));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }

    const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    await executor.executeInTransaction(async (execScript, runQuery) => {
      await execScript(sqlText);
      await runQuery('INSERT INTO "aece_schema_migrations" ("name") VALUES ($1)', [file]);
    });

    applied.push(file);
  }

  return { applied, skipped };
}

export async function checkMigrationsStatus(
  target: SqlExecutor | { executor: SqlExecutor },
  migrationsDir: string = resolveDefaultMigrationsDir(),
): Promise<MigrationStatus> {
  const executor = "executor" in target ? target.executor : target;
  const expected = listMigrationFiles(migrationsDir);

  const tableExistsRows = await executor.query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'aece_schema_migrations'
    ) AS exists`,
  );
  if (!tableExistsRows[0]?.exists) {
    return {
      migrationsOk: false,
      expected,
      applied: [],
      pending: expected,
    };
  }

  const rows = await executor.query<{ name: string }>(
    'SELECT "name" FROM "aece_schema_migrations" ORDER BY "name" ASC',
  );
  const applied = rows.map((r) => r.name);
  const appliedSet = new Set(applied);
  const pending = expected.filter((f) => !appliedSet.has(f));

  return {
    migrationsOk: pending.length === 0,
    expected,
    applied,
    pending,
  };
}
