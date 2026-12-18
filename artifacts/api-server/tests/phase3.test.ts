import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import {
  createDatabaseConnection,
  runAdditiveMigrations,
} from "@workspace/db";
import type { AppConfig } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { evaluateCognitionDeterministic } from "../src/services/cognition-engine.js";
import { DEFAULT_ETHICAL_WEIGHTS } from "../src/repositories/weights.repository.js";

function makeTestConfig(): AppConfig {
  return {
    nodeEnv: "test",
    isProduction: false,
    port: 0,
    logLevel: "silent",
    corsOrigins: ["http://localhost:5173"],
    requestBodyLimit: "1mb",
    ai: {
      provider: "ollama",
      ollamaBaseUrl: "http://127.0.0.1:11434",
      ollamaModel: "llama3.2",
      ollamaTimeoutMs: 500,
      cloudAiEnabled: false,
      openAiConfigured: false,
    },
  };
}

function makeTempDb() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-phase3-test-"));
  const dbPath = path.join(tempDir, "phase3.sqlite");
  const conn = createDatabaseConnection(dbPath);
  const mig = runAdditiveMigrations(conn.sqlite);
  return {
    conn,
    mig,
    cleanup: () => {
      conn.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected set-cookie header");
  return raw.split(";")[0];
}

test("cognition engine: deterministic across runs, handles insufficient evidence, and flags critical rights/safety risks", () => {
  const input = {
    mode: "ai" as const,
    title: "Hospital triage assistant",
    description:
      "An automated clinical triage model recommends delaying care for elderly patients without consent.",
    context: "Emergency department",
    decisionOwner: "Clinical Ethics Board",
    stakeholders: ["elderly patients", "attending clinicians"],
    benefits: "Reduces average wait time by 12%",
    potentialHarms: "Risk of delayed urgent treatment for vulnerable patients",
    evidence: ["Internal clinical simulation v2"],
    alternatives: ["Human physician review for all high-acuity cases"],
    safeguards: "Mandatory clinician sign-off before any triage deferral",
  };

  const run1 = evaluateCognitionDeterministic(input, DEFAULT_ETHICAL_WEIGHTS);
  const run2 = evaluateCognitionDeterministic(input, DEFAULT_ETHICAL_WEIGHTS);

  assert.equal(run1.frameworks.length, 5);
  assert.equal(run1.compositeScore, run2.compositeScore);
  assert.deepEqual(
    run1.frameworks.map((f) => f.score),
    run2.frameworks.map((f) => f.score),
  );
  assert.equal(run1.requiresHumanReview, true);
  assert.ok(run1.criticalAlerts.length >= 1);
  assert.ok(run1.verdict === "FLAGGED" || run1.verdict === "BLOCKED");

  const sparse = evaluateCognitionDeterministic(
    {
      mode: "human",
      title: "Sparse check",
      description: "Short scenario",
      stakeholders: [],
      evidence: [],
      alternatives: [],
    },
    DEFAULT_ETHICAL_WEIGHTS,
  );
  assert.equal(sparse.status, "insufficient_evidence");
  assert.equal(sparse.verdict, "INSUFFICIENT_EVIDENCE");
  assert.ok(sparse.evidenceRecords.some((e) => e.kind === "missing"));
});

test("database: phase 3 migrations apply cleanly and enforce append-only audit_events", () => {
  const { conn, mig, cleanup } = makeTempDb();
  try {
    assert.deepEqual(mig.applied, [
      "0001_baseline_foundation.sql",
      "0002_phase3_domain_foundation.sql",
      "0003_phase12_risk_fairness_persistence.sql",
      "0004_phase13_simulation_research_engines.sql",
      "0005_phase14_integration_governance.sql",
    ]);

    conn.sqlite
      .prepare(
        `INSERT INTO audit_events (event_type, resource_type, resource_id, action_summary, metadata_json, created_at)
         VALUES ('TEST_EVENT', 'system', '1', 'Initial audit entry', '{}', ?)`,
      )
      .run(Date.now());

    assert.throws(() => {
      conn.sqlite.prepare("UPDATE audit_events SET action_summary = 'tampered' WHERE id = 1").run();
    }, /append-only/);

    assert.throws(() => {
      conn.sqlite.prepare("DELETE FROM audit_events WHERE id = 1").run();
    }, /append-only/);
  } finally {
    cleanup();
  }
});

test("auth, workspace isolation, RBAC, and cognition lab end-to-end API", async () => {
  const { conn, cleanup } = makeTempDb();
  const app = createApp({
    config: makeTestConfig(),
    database: conn,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Unauthenticated /me indicates setupRequired: true
    const meBefore = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(meBefore.status, 200);
    const meBeforeJson = (await meBefore.json()) as {
      data: { authenticated: boolean; setupRequired: boolean };
    };
    assert.equal(meBeforeJson.data.authenticated, false);
    assert.equal(meBeforeJson.data.setupRequired, true);

    // 2. Protected route rejects unauthenticated caller
    const unauthAnalyses = await fetch(`${baseUrl}/api/v1/analyses`);
    assert.equal(unauthAnalyses.status, 401);

    // 3. Initial owner setup succeeds once
    const setupRes = await fetch(`${baseUrl}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "owner@aece.local",
        displayName: "Owner One",
        password: "StrongPassword123",
        workspaceName: "Alpha Governance",
      }),
    });
    assert.equal(setupRes.status, 201);
    const ownerCookie = extractCookieHeader(setupRes);
    const setupJson = (await setupRes.json()) as {
      data: { activeWorkspaceId: number };
    };
    const alphaWorkspaceId = setupJson.data.activeWorkspaceId;

    // 4. Second setup attempt is rejected
    const secondSetup = await fetch(`${baseUrl}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "attacker@aece.local",
        displayName: "Attacker",
        password: "StrongPassword123",
      }),
    });
    assert.equal(secondSetup.status, 403);

    // 5. Owner runs a Cognition Lab analysis
    const createAnalysisRes = await fetch(`${baseUrl}/api/v1/analyses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        mode: "human",
        title: "Remote village medical drone dispatch",
        description:
          "Dispatch emergency medical drone to a remote flooded village using verified weather telemetry.",
        context: "Disaster response",
        decisionOwner: "Logistics Lead",
        stakeholders: ["village residents", "medical staff"],
        benefits: "Delivers critical insulin within 20 minutes",
        potentialHarms: "Minor drone battery depletion risk",
        evidence: ["Weather radar clearance"],
        alternatives: ["Wait for road clearance (6 hours)"],
        safeguards: "Operator override and automated return-to-base",
      }),
    });
    assert.equal(createAnalysisRes.status, 201);
    const createdAnalysisJson = (await createAnalysisRes.json()) as {
      data: { id: number; frameworks: Array<{ framework: string }>; verdict: string };
    };
    assert.equal(createdAnalysisJson.data.frameworks.length, 5);
    const analysisId = createdAnalysisJson.data.id;

    // 6. Owner can retrieve saved analysis and audit trail
    const getAnalysisRes = await fetch(`${baseUrl}/api/v1/analyses/${analysisId}`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(getAnalysisRes.status, 200);

    const auditRes = await fetch(`${baseUrl}/api/v1/audit`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      data: { events: Array<{ eventType: string }> };
    };
    assert.ok(auditJson.data.events.some((e) => e.eventType === "ANALYSIS_CREATED"));

    // 7. Register second user -> isolated into their own workspace; cannot access Alpha Governance
    const user2Res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "analyst2@aece.local",
        displayName: "Analyst Two",
        password: "StrongPassword123",
        workspaceName: "Beta Workspace",
      }),
    });
    assert.equal(user2Res.status, 201);
    const user2Cookie = extractCookieHeader(user2Res);

    const crossWsRes = await fetch(`${baseUrl}/api/v1/analyses/${analysisId}`, {
      headers: {
        Cookie: user2Cookie,
        "x-workspace-id": String(alphaWorkspaceId),
      },
    });
    assert.equal(crossWsRes.status, 403);

    // 8. Logout invalidates session cookie
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: { Cookie: user2Cookie },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/v1/analyses`, {
      headers: { Cookie: user2Cookie },
    });
    assert.equal(afterLogout.status, 401);

    // 9. Login with invalid credentials fails; valid credentials succeed
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@aece.local", password: "wrong-password" }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@aece.local", password: "StrongPassword123" }),
    });
    assert.equal(goodLogin.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});
