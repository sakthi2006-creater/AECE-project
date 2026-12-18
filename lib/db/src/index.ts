import fs from "node:fs";
import path from "node:path";
import pg, { type Pool, type PoolConfig } from "pg";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema/index.js";
import { resolveDbPackageRoot } from "./paths.js";
import { checkMigrationsStatus, type SqlExecutor } from "./migrator.js";

const { Pool: PgPool } = pg;

export type AeceDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;
export type DatabaseDriver = "postgres" | "pglite";

export interface DatabaseConnection {
  driver: DatabaseDriver;
  dialect: "postgresql";
  db: AeceDatabase;
  executor: SqlExecutor;
  targetLabel: string;
  pool?: Pool;
  close: () => Promise<void>;
}

export interface DatabaseHealth {
  connected: boolean;
  dialect: "postgresql";
  driver: DatabaseDriver;
  dbPath: string;
  migrationsOk: boolean;
  appliedMigrations: number;
  expectedMigrations: number;
  pendingMigrations: string[];
  integrityOk: boolean;
  tables: {
    decisions: number;
    feedback: number;
    ethical_weights: number;
  };
  error?: string;
}

export interface CreateDatabaseOptions {
  nodeEnv?: string;
  databaseUrl?: string;
  pgliteDataDir?: string;
  pgPoolMax?: number;
  pgSsl?: boolean;
  onPoolError?: (err: Error) => void;
}

export function isValidPostgresUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function sanitizePostgresTargetLabel(raw: string): string {
  try {
    const parsed = new URL(raw);
    const dbName = parsed.pathname.replace(/^\/+/, "") || "postgres";
    return `postgresql://${parsed.hostname}/${dbName}`;
  } catch {
    return "postgresql://configured";
  }
}

export function resolvePgliteDataDir(overrideDir?: string): string {
  const configured = overrideDir ?? process.env["PGLITE_DATA_DIR"];
  if (configured && configured.trim().length > 0) {
    return configured.trim() === ":memory:" ? ":memory:" : path.resolve(configured.trim());
  }
  return path.resolve(resolveDbPackageRoot(), "pglite-data");
}

function resolveSslConfig(
  databaseUrl: string,
  explicitSsl?: boolean,
): PoolConfig["ssl"] | undefined {
  if (explicitSsl === false) return undefined;
  try {
    const parsed = new URL(databaseUrl);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    if (sslMode === "disable") return undefined;
    if (
      explicitSsl === undefined &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return undefined;
    }
  } catch {
    // default to verified TLS
  }
  return { rejectUnauthorized: true };
}

export async function createDatabaseConnection(
  options: CreateDatabaseOptions = {},
): Promise<DatabaseConnection> {
  const nodeEnv = options.nodeEnv ?? process.env["NODE_ENV"] ?? "development";
  const databaseUrl = (options.databaseUrl ?? process.env["DATABASE_URL"])?.trim();

  if (nodeEnv === "production" && !options.pgliteDataDir) {
    if (!databaseUrl || !isValidPostgresUrl(databaseUrl)) {
      throw new Error(
        "Production startup requires a valid PostgreSQL DATABASE_URL (postgres:// or postgresql://). Refusing to fall back to PGlite or SQLite.",
      );
    }
  }

  if (databaseUrl && !options.pgliteDataDir) {
    if (!isValidPostgresUrl(databaseUrl)) {
      throw new Error("Invalid DATABASE_URL: expected a valid postgres:// or postgresql:// URI.");
    }

    const maxPool = Math.max(1, Math.min(20, options.pgPoolMax ?? 5));
    const pool = new PgPool({
      connectionString: databaseUrl,
      max: maxPool,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: resolveSslConfig(databaseUrl, options.pgSsl),
    });

    pool.on("error", (err) => {
      options.onPoolError?.(err);
    });

    try {
      await pool.query("SELECT 1");
    } catch (err) {
      await pool.end().catch(() => undefined);
      const reason = err instanceof Error ? err.message : "Unable to connect to PostgreSQL";
      throw new Error(`PostgreSQL connection check failed (${sanitizePostgresTargetLabel(databaseUrl)}): ${reason}`);
    }

    const executor: SqlExecutor = {
      async query<T extends Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]> {
        const res = await pool.query<T>(sqlText, params);
        return res.rows;
      },
      async executeInTransaction(fn) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await fn(
            async (scriptSql) => {
              await client.query(scriptSql);
            },
            async <T extends Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]> => {
              const res = await client.query<T>(sqlText, params);
              return res.rows;
            },
          );
          await client.query("COMMIT");
        } catch (err) {
          await client.query("ROLLBACK").catch(() => undefined);
          throw err;
        } finally {
          client.release();
        }
      },
    };

    const db = drizzleNodePg(pool, { schema }) as unknown as AeceDatabase;
    return {
      driver: "postgres",
      dialect: "postgresql",
      db,
      executor,
      targetLabel: sanitizePostgresTargetLabel(databaseUrl),
      pool,
      close: async () => {
        await pool.end();
      },
    };
  }

  const dataDir = resolvePgliteDataDir(options.pgliteDataDir);
  if (dataDir !== ":memory:") {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");

  const pglite = dataDir === ":memory:" ? new PGlite() : new PGlite(dataDir);
  await pglite.waitReady;

  const executor: SqlExecutor = {
    async query<T extends Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]> {
      const res = await pglite.query<T>(sqlText, params);
      return res.rows;
    },
    async executeInTransaction(fn) {
      await pglite.transaction(async (tx) => {
        await fn(
          async (scriptSql) => {
            await tx.exec(scriptSql);
          },
          async <T extends Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]> => {
            const res = await tx.query<T>(sqlText, params);
            return res.rows;
          },
        );
      });
    },
  };

  const db = drizzlePglite(pglite, { schema }) as unknown as AeceDatabase;
  return {
    driver: "pglite",
    dialect: "postgresql",
    db,
    executor,
    targetLabel: dataDir === ":memory:" ? ":memory:" : `pglite://${path.basename(dataDir)}`,
    close: async () => {
      await pglite.close();
    },
  };
}

export async function checkDatabaseHealth(
  conn: Pick<DatabaseConnection, "executor" | "driver" | "targetLabel">,
): Promise<DatabaseHealth> {
  try {
    await conn.executor.query("SELECT 1");
    const migStatus = await checkMigrationsStatus(conn);

    const countTable = async (table: string): Promise<number> => {
      const existsRows = await conn.executor.query<{ exists: boolean }>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = $1
        ) AS exists`,
        [table],
      );
      if (!existsRows[0]?.exists) return 0;
      const rows = await conn.executor.query<{ count: string | number }>(
        `SELECT COUNT(*)::int AS count FROM "${table}"`,
      );
      return Number(rows[0]?.count ?? 0);
    };

    const [decisions, feedback, ethical_weights] = await Promise.all([
      countTable("decisions"),
      countTable("feedback"),
      countTable("ethical_weights"),
    ]);

    return {
      connected: true,
      dialect: "postgresql",
      driver: conn.driver,
      dbPath: conn.targetLabel,
      migrationsOk: migStatus.migrationsOk,
      appliedMigrations: migStatus.applied.length,
      expectedMigrations: migStatus.expected.length,
      pendingMigrations: migStatus.pending,
      integrityOk: migStatus.migrationsOk,
      tables: {
        decisions,
        feedback,
        ethical_weights,
      },
      ...(migStatus.migrationsOk
        ? {}
        : { error: `Pending PostgreSQL migrations: ${migStatus.pending.join(", ")}` }),
    };
  } catch (err) {
    return {
      connected: false,
      dialect: "postgresql",
      driver: conn.driver,
      dbPath: conn.targetLabel,
      migrationsOk: false,
      appliedMigrations: 0,
      expectedMigrations: 0,
      pendingMigrations: [],
      integrityOk: false,
      tables: { decisions: 0, feedback: 0, ethical_weights: 0 },
      error: err instanceof Error ? err.message : "PostgreSQL health check failed",
    };
  }
}

export * from "./schema/index.js";
export * from "./migrator.js";
export * from "./paths.js";
