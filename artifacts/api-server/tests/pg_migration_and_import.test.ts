import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import {
  checkDatabaseHealth,
  createDatabaseConnection,
  resolveDbPackageRoot,
  runAdditiveMigrations,
  usersTable,
} from "@workspace/db";
import { importSqliteToPostgres } from "@workspace/db/sqlite-importer";
import { AuditRepository } from "../src/repositories/audit.repository.js";

test("postgresql: fails cleanly in production when DATABASE_URL is missing or invalid", async () => {
  await assert.rejects(
    async () => createDatabaseConnection({ nodeEnv: "production", databaseUrl: "" }),
    /DATABASE_URL/,
  );
  await assert.rejects(
    async () => createDatabaseConnection({ nodeEnv: "production", databaseUrl: "sqlite://invalid" }),
    /DATABASE_URL/,
  );
});

test("postgresql readiness: reports incomplete migrations as unready until all migrations run", async () => {
  const conn = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: ":memory:" });
  try {
    const before = await checkDatabaseHealth(conn);
    assert.equal(before.connected, true);
    assert.equal(before.migrationsOk, false);
    assert.equal(before.integrityOk, false);
    assert.ok(before.pendingMigrations.length >= 5);

    await runAdditiveMigrations(conn);

    const after = await checkDatabaseHealth(conn);
    assert.equal(after.connected, true);
    assert.equal(after.migrationsOk, true);
    assert.equal(after.integrityOk, true);
    assert.equal(after.pendingMigrations.length, 0);
  } finally {
    await conn.close();
  }
});

test("sqlite-to-postgres import: dry-run, explicit confirmation, FK order, sequence reset, audit chain check, and non-empty abort", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-sqlite-import-"));
  const sqlitePath = path.join(tempDir, "source.sqlite");
  const sqliteMigrationsDir = path.join(resolveDbPackageRoot(), "migrations");

  // Build an isolated SQLite fixture using the historical SQLite migrations
  const sqlite = new Database(sqlitePath);
  try {
    const migFiles = fs
      .readdirSync(sqliteMigrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of migFiles) {
      sqlite.exec(fs.readFileSync(path.join(sqliteMigrationsDir, file), "utf-8"));
    }

    const sec = Math.floor(Date.now() / 1000);
    const createdAtMs = sec * 1000;
    sqlite
      .prepare(
        "INSERT INTO users (id, email, display_name, password_hash, is_active, created_at, updated_at) VALUES (1, 'mig@aece.local', 'Migrated Owner', 'scrypt$salt$hash', 1, ?, ?)",
      )
      .run(sec, sec);
    sqlite
      .prepare(
        "INSERT INTO workspaces (id, slug, name, description, created_by_user_id, created_at) VALUES (1, 'mig-ws', 'Migrated WS', 'Preserved', 1, ?)",
      )
      .run(sec);
    sqlite
      .prepare(
        "INSERT INTO workspace_members (id, workspace_id, user_id, role, created_at) VALUES (1, 1, 1, 'owner', ?)",
      )
      .run(sec);
    sqlite
      .prepare(
        "INSERT INTO decisions (id, workspace_id, scenario, ethical_score, decision, explanation, alternatives, framework_scores, is_overridden, timestamp) VALUES (1, 1, 'Preserved decision', 74.5, 'CONDITIONAL', 'Preserved explanation', '[]', '{}', 1, ?)",
      )
      .run(sec);

    const metadataJson = JSON.stringify({ migrated: true });
    const eventHash = createHash("sha256")
      .update(
        JSON.stringify([
          "GENESIS",
          1,
          1,
          "OWNER_BOOTSTRAP",
          "workspace",
          "1",
          "Migrated owner bootstrap",
          metadataJson,
          createdAtMs,
        ]),
      )
      .digest("hex");

    sqlite
      .prepare(
        "INSERT INTO audit_events (id, workspace_id, actor_user_id, event_type, resource_type, resource_id, action_summary, metadata_json, prev_hash, event_hash, created_at) VALUES (1, 1, 1, 'OWNER_BOOTSTRAP', 'workspace', '1', 'Migrated owner bootstrap', ?, 'GENESIS', ?, ?)",
      )
      .run(metadataJson, eventHash, sec);
  } finally {
    sqlite.close();
  }

  const pgConn = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: ":memory:" });
  try {
    // 1. Default dry-run makes zero writes
    const dryReport = await importSqliteToPostgres({
      sqlitePath,
      target: pgConn,
    });
    assert.equal(dryReport.dryRun, true);
    assert.equal(dryReport.totalSourceRows, 5);
    assert.equal(dryReport.totalImportedRows, 0);

    // 2. Confirmed import migrates all rows, restores sequences, and verifies hash chain
    const importReport = await importSqliteToPostgres({
      sqlitePath,
      target: pgConn,
      confirmWrite: true,
    });
    assert.equal(importReport.dryRun, false);
    assert.equal(importReport.totalSourceRows, 5);
    assert.equal(importReport.totalImportedRows, 5);
    assert.equal(importReport.auditIntegrityVerified, true);
    assert.ok(importReport.tables.every((t) => t.matched));

    // Verify serial sequence restored: inserting a new user gets id = 2 (no PK collision!)
    const [nextUser] = await pgConn.db
      .insert(usersTable)
      .values({
        email: "post-import@aece.local",
        displayName: "Post Import",
        passwordHash: "scrypt$a$b",
        isActive: true,
      })
      .returning();
    assert.equal(nextUser.id, 2);

    // Verify audit chain stays valid when appending new event after import
    const auditRepo = new AuditRepository(pgConn.db);
    await auditRepo.append({
      workspaceId: 1,
      actorUserId: 1,
      eventType: "USER_LOGIN",
      resourceType: "session",
      resourceId: "1",
      actionSummary: "Post-import login",
    });
    const integrity = await auditRepo.verifyIntegrity(1);
    assert.equal(integrity.valid, true);
    assert.equal(integrity.chainedCount, 2);

    // 3. Re-running import against non-empty PostgreSQL aborts safely
    await assert.rejects(
      async () =>
        importSqliteToPostgres({
          sqlitePath,
          target: pgConn,
          confirmWrite: true,
        }),
      /non-empty/,
    );
  } finally {
    await pgConn.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
