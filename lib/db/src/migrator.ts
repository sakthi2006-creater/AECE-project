import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { resolveDbPackageRoot } from "./paths.js";

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

export function resolveDefaultMigrationsDir(): string {
  const candidates = [
    path.resolve(resolveDbPackageRoot(), "migrations"),
    path.resolve(process.cwd(), "lib", "db", "migrations"),
    path.resolve(process.cwd(), "migrations"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  throw new Error(
    `AECE SQLite migrations directory not found. Checked: ${candidates.join(", ")}`,
  );
}

/**
 * Applies additive SQLite migrations in lexical order inside a transaction.
 * Existing tables and rows are preserved; each migration runs at most once.
 */
export function runAdditiveMigrations(
  sqlite: Database.Database,
  migrationsDir: string = resolveDefaultMigrationsDir(),
): MigrationResult {
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory does not exist: ${migrationsDir}`);
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  if (files.length === 0) {
    throw new Error(`No .sql migration files found in: ${migrationsDir}`);
  }

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS "aece_schema_migrations" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "name" text NOT NULL UNIQUE,
      "applied_at" integer NOT NULL
    );
  `);

  const existingRows = sqlite
    .prepare('SELECT name FROM "aece_schema_migrations"')
    .all() as Array<{ name: string }>;
  const appliedSet = new Set(existingRows.map((r) => r.name));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }

    const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    const runOne = sqlite.transaction(() => {
      sqlite.exec(sqlText);
      sqlite
        .prepare('INSERT INTO "aece_schema_migrations" ("name", "applied_at") VALUES (?, ?)')
        .run(file, Date.now());
    });

    runOne();
    applied.push(file);
  }

  return { applied, skipped };
}
