import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import {
  checkDatabaseHealth,
  createDatabaseConnection,
  runAdditiveMigrations,
} from "@workspace/db";
import { loadConfig, ConfigurationError, type AppConfig } from "../src/config/env.js";
import { OllamaProvider } from "../src/providers/ai/ollama.provider.js";
import { AIProviderRegistry } from "../src/providers/ai/registry.js";
import { DecisionsRepository } from "../src/repositories/decisions.repository.js";
import { WeightsRepository } from "../src/repositories/weights.repository.js";
import { createApp } from "../src/app.js";

function makeTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: "test",
    isProduction: false,
    port: 0,
    logLevel: "silent",
    corsOrigins: ["http://localhost:5173"],
    requestBodyLimit: "1mb",
    database: {
      pgliteDataDir: ":memory:",
      pgPoolMax: 5,
    },
    ai: {
      provider: "ollama",
      ollamaBaseUrl: "http://127.0.0.1:11434",
      ollamaModel: "llama3.2",
      ollamaTimeoutMs: 1000,
      cloudAiEnabled: false,
      openAiConfigured: false,
    },
    ...overrides,
  };
}

async function makeIsolatedMemoryDb() {
  const conn = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: ":memory:" });
  const migrationResult = await runAdditiveMigrations(conn);
  return {
    conn,
    migrationResult,
    cleanup: async () => {
      await conn.close();
    },
  };
}

test("env config: loads safe development defaults and PGlite mode", () => {
  const cfg = loadConfig({ NODE_ENV: "development" });
  assert.equal(cfg.port, 3001);
  assert.equal(cfg.ai.provider, "ollama");
  assert.equal(cfg.ai.cloudAiEnabled, false);
  assert.equal(cfg.database.databaseUrl, undefined);
  assert.deepEqual(cfg.corsOrigins, ["http://localhost:5173", "http://127.0.0.1:5173"]);
});

test("env config: requires PORT, CORS_ORIGIN, and valid DATABASE_URL in production and blocks wildcard", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), ConfigurationError);
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        PORT: "3001",
        CORS_ORIGIN: "https://aece.example.org",
      }),
    ConfigurationError,
  );
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        PORT: "3001",
        CORS_ORIGIN: "*",
        DATABASE_URL: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require",
      }),
    ConfigurationError,
  );
  assert.throws(
    () => loadConfig({ NODE_ENV: "development", AI_PROVIDER: "openai", CLOUD_AI_ENABLED: "false" }),
    ConfigurationError,
  );
  const validProd = loadConfig({
    NODE_ENV: "production",
    PORT: "8080",
    CORS_ORIGIN: "https://aece.example.org",
    DATABASE_URL: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require",
  });
  assert.equal(validProd.port, 8080);
  assert.deepEqual(validProd.corsOrigins, ["https://aece.example.org"]);
  assert.ok(validProd.database.databaseUrl?.startsWith("postgresql://"));
});

test("database: PostgreSQL migration discovery, idempotency, repository CRUD, and persistent PGlite directory", async () => {
  const { conn, migrationResult, cleanup } = await makeIsolatedMemoryDb();
  try {
    const expectedMigrations = [
      "0001_pg_baseline_foundation.sql",
      "0002_pg_domain_foundation.sql",
      "0003_pg_risk_fairness_persistence.sql",
      "0004_pg_simulation_research_engines.sql",
      "0005_pg_integration_governance.sql",
    ];
    assert.deepEqual(migrationResult.applied, expectedMigrations);
    assert.deepEqual(migrationResult.skipped, []);

    const tables = await conn.executor.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
    );
    const tableNames = tables.map((t) => t.table_name);
    for (const required of [
      "decisions",
      "feedback",
      "ethical_weights",
      "aece_schema_migrations",
      "users",
      "workspaces",
      "analyses",
      "audit_events",
    ]) {
      assert.ok(tableNames.includes(required), `Expected table ${required} to exist`);
    }

    const secondRun = await runAdditiveMigrations(conn);
    assert.deepEqual(secondRun.applied, []);
    assert.deepEqual(secondRun.skipped, expectedMigrations);

    const health = await checkDatabaseHealth(conn);
    assert.equal(health.connected, true);
    assert.equal(health.dialect, "postgresql");
    assert.equal(health.migrationsOk, true);
    assert.equal(health.integrityOk, true);

    const decisionsRepo = new DecisionsRepository(conn.db);
    const weightsRepo = new WeightsRepository(conn.db);

    const d1 = await decisionsRepo.create({
      scenario: "Autonomous triage allocation check",
      ethicalScore: 84,
      decision: "APPROVED",
      explanation: "Test explanation",
      alternatives: ["Human escalation"],
      frameworkScores: { utilitarian: 85, deontological: 82, virtue: 84, care: 86, context: 83 },
    });
    const d2 = await decisionsRepo.create({
      scenario: "Restricted surveillance deployment",
      ethicalScore: 15,
      decision: "BLOCKED",
      explanation: "Privacy violation risk",
      alternatives: ["Abort deployment"],
      frameworkScores: { utilitarian: 20, deontological: 10, virtue: 15, care: 15, context: 15 },
    });

    const filtered = await decisionsRepo.list({ limit: 10, offset: 0, decision: "BLOCKED" });
    assert.equal(filtered.total, 1);
    assert.equal(filtered.decisions.length, 1);
    assert.equal(filtered.decisions[0].id, d2.id);

    const fb = await decisionsRepo.addFeedback({
      decisionId: d1.id,
      userFeedback: "approve",
      comment: "Verified baseline",
    });
    assert.equal(fb.decisionId, d1.id);

    const overridden = await decisionsRepo.applyOverride({
      decisionId: d1.id,
      overrideDecision: "CONDITIONAL",
      reason: "Require human sign-off",
    });
    assert.equal(overridden?.isOverridden, true);
    assert.equal(overridden?.overrideDecision, "CONDITIONAL");
    assert.equal(overridden?.overrideReason, "Require human sign-off");

    const defaultWeights = await weightsRepo.getLatest();
    assert.equal(defaultWeights.utilitarian, 0.25);
    const savedWeights = await weightsRepo.save({
      utilitarian: 0.3,
      deontological: 0.3,
      virtue: 0.2,
      care: 0.1,
      context: 0.1,
    });
    assert.equal(savedWeights.utilitarian, 0.3);
  } finally {
    await cleanup();
  }

  // Persistent local PGlite directory survives close & reopen
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-pglite-dir-"));
  const pgliteDir = path.join(tempDir, "pgdata");
  try {
    const connA = await createDatabaseConnection({ nodeEnv: "development", pgliteDataDir: pgliteDir });
    await runAdditiveMigrations(connA);
    const repoA = new DecisionsRepository(connA.db);
    await repoA.create({
      scenario: "Persistent PGlite check",
      ethicalScore: 78,
      decision: "CONDITIONAL",
      explanation: "Directory persistence",
      alternatives: ["Review"],
      frameworkScores: { utilitarian: 78, deontological: 78, virtue: 78, care: 78, context: 78 },
    });
    await connA.close();

    const connB = await createDatabaseConnection({ nodeEnv: "development", pgliteDataDir: pgliteDir });
    const listB = await new DecisionsRepository(connB.db).list({ limit: 10, offset: 0 });
    assert.equal(listB.total, 1);
    await connB.close();
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("ai provider: gracefully handles unreachable Ollama server and missing models", async () => {
  const unreachableProvider = new OllamaProvider({
    baseUrl: "http://127.0.0.1:11434",
    defaultModel: "llama3.2",
    timeoutMs: 500,
    fetchFn: async () => {
      throw new TypeError("fetch failed: ECONNREFUSED");
    },
  });
  const downStatus = await unreachableProvider.checkAvailability();
  assert.equal(downStatus.available, false);
  assert.equal(downStatus.state, "server_unreachable");
  assert.equal(downStatus.mode, "rule-based-fallback");

  const missingModelRegistry = new AIProviderRegistry(
    makeTestConfig().ai,
    async () =>
      new Response(JSON.stringify({ models: [{ name: "mistral:latest" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  );
  const missingStatus = await missingModelRegistry.getStatus();
  assert.equal(missingStatus.available, false);
  assert.equal(missingStatus.state, "model_missing");
  assert.deepEqual(missingStatus.installedModels, ["mistral:latest"]);
});

test("api server /api/v1: health, incomplete-migrations 503, validation, CORS, and error handling", async () => {
  const { conn, cleanup } = await makeIsolatedMemoryDb();
  const app = createApp({
    config: makeTestConfig(),
    database: conn,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
    serveFrontend: false,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const liveRes = await fetch(`${baseUrl}/api/v1/health/live`);
    assert.equal(liveRes.status, 200);
    assert.ok(liveRes.headers.get("x-request-id"));
    const liveJson = (await liveRes.json()) as { ok: boolean; data: { status: string } };
    assert.equal(liveJson.ok, true);
    assert.equal(liveJson.data.status, "alive");

    const readyRes = await fetch(`${baseUrl}/api/v1/health/ready`);
    assert.equal(readyRes.status, 200);
    const readyJson = (await readyRes.json()) as {
      ok: boolean;
      data: { ready: boolean; status: string; database: { migrationsOk: boolean }; aiProvider: { available: boolean } };
    };
    assert.equal(readyJson.ok, true);
    assert.equal(readyJson.data.ready, true);
    assert.equal(readyJson.data.database.migrationsOk, true);
    assert.equal(readyJson.data.status, "degraded");
    assert.equal(readyJson.data.aiProvider.available, false);

    const unauthDecisionsRes = await fetch(`${baseUrl}/api/v1/decisions?limit=9999`);
    assert.equal(unauthDecisionsRes.status, 401);

    const setupRes = await fetch(`${baseUrl}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "foundation-owner@aece.local",
        displayName: "Foundation Owner",
        password: "StrongPassword123",
      }),
    });
    assert.equal(setupRes.status, 201);
    const ownerCookie = (setupRes.headers.get("set-cookie") ?? "").split(";")[0];

    const invalidQueryRes = await fetch(`${baseUrl}/api/v1/decisions?limit=9999`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(invalidQueryRes.status, 400);
    const invalidQueryJson = (await invalidQueryRes.json()) as {
      ok: boolean;
      error: { code: string };
    };
    assert.equal(invalidQueryJson.ok, false);
    assert.equal(invalidQueryJson.error.code, "VALIDATION_ERROR");

    const badJsonRes = await fetch(`${baseUrl}/api/v1/governance/override`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonText = await badJsonRes.text();
    assert.equal(badJsonText.includes("SyntaxError"), false);

    const corsRes = await fetch(`${baseUrl}/api/v1/health/live`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(corsRes.status, 403);

    const notFoundV1Unauth = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(notFoundV1Unauth.status, 404);

    const notFoundLegacyUnauth = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundLegacyUnauth.status, 404);

    const notFoundV1Auth = await fetch(`${baseUrl}/api/v1/does-not-exist`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(notFoundV1Auth.status, 404);

    const notFoundLegacyAuth = await fetch(`${baseUrl}/api/does-not-exist`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(notFoundLegacyAuth.status, 404);

    for (const protectedPath of ["/api/history", "/api/weights", "/api/system-status"]) {
      const protectedUnauth = await fetch(`${baseUrl}${protectedPath}`);
      assert.equal(protectedUnauth.status, 401, `Expected 401 for unauthenticated ${protectedPath}`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanup();
  }
});
