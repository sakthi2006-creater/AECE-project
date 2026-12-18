import fs from "node:fs";
import path from "node:path";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "./schema/index.js";
import { resolveDbPackageRoot } from "./paths.js";

export type AeceDatabase = BetterSQLite3Database<typeof schema>;

export interface DatabaseConnection {
  db: AeceDatabase;
  sqlite: Database.Database;
  dbPath: string;
  close: () => void;
}

export interface DatabaseHealth {
  connected: boolean;
  dialect: "sqlite";
  dbPath: string;
  integrityOk: boolean;
  tables: {
    decisions: number;
    feedback: number;
    ethical_weights: number;
  };
  error?: string;
}

export function resolveSqliteDbPath(overridePath?: string): string {
  const configured = overridePath ?? process.env["SQLITE_DB_PATH"];
  if (configured && configured.trim().length > 0) {
    return configured === ":memory:" ? ":memory:" : path.resolve(configured);
  }
  return path.resolve(resolveDbPackageRoot(), "sqlite.db");
}

export function createDatabaseConnection(overridePath?: string): DatabaseConnection {
  const dbPath = resolveSqliteDbPath(overridePath);
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  if (dbPath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  const db = drizzle(sqlite, { schema });
  return {
    db,
    sqlite,
    dbPath,
    close: () => sqlite.close(),
  };
}

export function checkDatabaseHealth(conn: Pick<DatabaseConnection, "sqlite" | "dbPath">): DatabaseHealth {
  try {
    conn.sqlite.prepare("SELECT 1").get();
    const integrityRows = conn.sqlite.pragma("integrity_check") as Array<{ integrity_check?: string }>;
    const integrityOk = integrityRows.some((r) => r.integrity_check === "ok");

    const countTable = (table: string): number => {
      const exists = conn.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
        .get(table) as { name?: string } | undefined;
      if (!exists) return 0;
      const row = conn.sqlite.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as { count: number };
      return Number(row.count);
    };

    return {
      connected: true,
      dialect: "sqlite",
      dbPath: conn.dbPath,
      integrityOk,
      tables: {
        decisions: countTable("decisions"),
        feedback: countTable("feedback"),
        ethical_weights: countTable("ethical_weights"),
      },
    };
  } catch (err) {
    return {
      connected: false,
      dialect: "sqlite",
      dbPath: conn.dbPath,
      integrityOk: false,
      tables: { decisions: 0, feedback: 0, ethical_weights: 0 },
      error: err instanceof Error ? err.message : "Database health check failed",
    };
  }
}

const defaultConnection = createDatabaseConnection();

export const db: AeceDatabase = defaultConnection.db;
export const sqliteConnection: Database.Database = defaultConnection.sqlite;
export const activeDbPath: string = defaultConnection.dbPath;
export function closeDefaultDatabase(): void {
  defaultConnection.close();
}

export * from "./schema/index.js";
export * from "./migrator.js";
