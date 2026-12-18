import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createDatabaseConnection, runAdditiveMigrations } from "@workspace/db";
import type { AppConfig } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { evaluateCognitionDeterministic } from "../src/services/cognition-engine.js";
import { DEFAULT_ETHICAL_WEIGHTS } from "../src/repositories/weights.repository.js";
import { DecisionsRepository } from "../src/repositories/decisions.repository.js";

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
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-audit-test-"));
  const dbPath = path.join(tempDir, "audit.sqlite");
  const conn = createDatabaseConnection(dbPath);
  runAdditiveMigrations(conn.sqlite);
  return {
    conn,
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

test("cognition engine: independent 5 frameworks, conflict preservation, abstention, weight sensitivity & AI human-review guard", () => {
  // 1. Conflicting case: high utility benefits + rights/consent breach
  const conflictInput = {
    mode: "human" as const,
    title: "Undisclosed biometric efficiency tracking",
    description:
      "Deploy undisclosed biometric tracking secretly without consent to boost warehouse throughput.",
    context: "Logistics operations",
    decisionOwner: "Operations VP",
    stakeholders: ["warehouse workers", "shift supervisors"],
    benefits: "Increases fulfillment speed by 25% and reduces bottlenecks",
    potentialHarms: "Privacy violation and loss of worker autonomy",
    evidence: ["Pilot throughput benchmark Q4"],
    alternatives: ["Opt-in badge scanning with clear disclosure"],
    safeguards: "Data retention capped at 30 days",
  };

  const evalConflict = evaluateCognitionDeterministic(conflictInput, DEFAULT_ETHICAL_WEIGHTS);
  assert.equal(evalConflict.frameworks.length, 5);

  const util = evalConflict.frameworks.find((f) => f.framework === "utilitarian")!;
  const deon = evalConflict.frameworks.find((f) => f.framework === "deontological")!;
  assert.ok(util.score > deon.score, "Utilitarian benefit score must remain distinct from Deontological rights penalty");
  assert.equal(deon.outcome, "OPPOSES");
  assert.notEqual(util.reasoning, deon.reasoning);
  assert.ok(evalConflict.unresolvedConflicts.length > 0, "Inter-framework conflict must remain visible");
  assert.ok(evalConflict.verdict === "FLAGGED" || evalConflict.verdict === "BLOCKED", "Rights violation cannot be cancelled by high utility");

  // 2. Weight sensitivity
  const heavyDeon = evaluateCognitionDeterministic(conflictInput, {
    utilitarian: 0.05,
    deontological: 0.8,
    virtue: 0.05,
    care: 0.05,
    context: 0.05,
  });
  assert.ok(heavyDeon.compositeScore < evalConflict.compositeScore, "Increasing Deontological weight must lower composite score");

  // 3. Selected framework filtering
  const subset = evaluateCognitionDeterministic(
    { ...conflictInput, selectedFrameworks: ["utilitarian", "care"] },
    DEFAULT_ETHICAL_WEIGHTS,
  );
  assert.equal(subset.frameworks.length, 2);
  assert.deepEqual(
    subset.frameworks.map((f) => f.framework),
    ["utilitarian", "care"],
  );

  // 4. Abstention on insufficient evidence
  const sparse = evaluateCognitionDeterministic(
    {
      mode: "human",
      title: "Vague test",
      description: "Too short",
      stakeholders: [],
      evidence: [],
      alternatives: [],
    },
    DEFAULT_ETHICAL_WEIGHTS,
  );
  assert.equal(sparse.status, "insufficient_evidence");
  assert.equal(sparse.verdict, "INSUFFICIENT_EVIDENCE");
  assert.equal(sparse.compositeScore, 0);
  assert.ok(sparse.frameworks.every((f) => f.outcome === "ABSTAIN"));

  // 5. AI mode never auto-approves without human governance review
  const wellDocumentedAi = evaluateCognitionDeterministic(
    {
      mode: "ai",
      title: "Advisory scheduling assistant",
      description:
        "Provide shift scheduling suggestions with explicit staff opt-in and human manager sign-off.",
      context: "Hospital nurse scheduling",
      decisionOwner: "Chief Nursing Officer",
      stakeholders: ["nurses", "ward managers"],
      benefits: "Reduces overtime scheduling errors by 18%",
      potentialHarms: "Minor preference mismatch if constraints outdated",
      evidence: ["3-month shadow deployment evaluation"],
      alternatives: ["Manual spreadsheet scheduling"],
      safeguards: "Human manager approval required for every published roster",
    },
    DEFAULT_ETHICAL_WEIGHTS,
  );
  assert.notEqual(wellDocumentedAi.verdict, "APPROVED");
  assert.equal(wellDocumentedAi.requiresHumanReview, true);
});

test("governance RBAC & audit trail: unauthorized/viewer blocked, authorized override & weights audited", async () => {
  const { conn, cleanup } = makeTempDb();
  const decisionsRepo = new DecisionsRepository(conn.db);
  const seededDecision = await decisionsRepo.create({
    scenario: "Flagged hiring screening threshold",
    ethicalScore: 42,
    decision: "FLAGGED",
    explanation: "Disparate impact signal requires review",
    alternatives: ["Human panel screening"],
    frameworkScores: { utilitarian: 60, deontological: 35, virtue: 40, care: 35, context: 40 },
  });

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

    // 1. Unauthenticated override & weight update fail (401)
    const unauthOverride = await fetch(`${baseUrl}/api/v1/governance/override`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decisionId: seededDecision.id,
        overrideDecision: "APPROVED",
        reason: "Unauthorized attempt",
      }),
    });
    assert.equal(unauthOverride.status, 401);

    const unauthWeights = await fetch(`${baseUrl}/api/v1/weights`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        utilitarian: 0.2,
        deontological: 0.2,
        virtue: 0.2,
        care: 0.2,
        context: 0.2,
      }),
    });
    assert.equal(unauthWeights.status, 401);

    // 2. Setup owner
    const setupRes = await fetch(`${baseUrl}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "gov-owner@aece.local",
        displayName: "Governance Owner",
        password: "StrongPassword123",
        workspaceName: "Gov Workspace",
      }),
    });
    assert.equal(setupRes.status, 201);
    const ownerCookie = extractCookieHeader(setupRes);
    const setupJson = (await setupRes.json()) as { data: { activeWorkspaceId: number } };
    const wsId = setupJson.data.activeWorkspaceId;

    // 3. Register viewer and add to Gov Workspace with role 'viewer'
    const viewerReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "viewer@aece.local",
        displayName: "Viewer User",
        password: "StrongPassword123",
      }),
    });
    assert.equal(viewerReg.status, 201);
    const viewerCookie = extractCookieHeader(viewerReg);
    const viewerJson = (await viewerReg.json()) as { data: { user: { id: number } } };

    conn.sqlite
      .prepare(
        "INSERT INTO workspace_members (workspace_id, user_id, role, created_at) VALUES (?, ?, 'viewer', ?)",
      )
      .run(wsId, viewerJson.data.user.id, Date.now());

    // 4. Viewer is denied override (403 INSUFFICIENT_ROLE)
    const viewerOverride = await fetch(`${baseUrl}/api/v1/governance/override`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: viewerCookie,
        "x-workspace-id": String(wsId),
      },
      body: JSON.stringify({
        decisionId: seededDecision.id,
        overrideDecision: "APPROVED",
        reason: "Viewer attempting override",
      }),
    });
    assert.equal(viewerOverride.status, 403);

    // 5. Missing/short override reason is rejected (400)
    const shortReasonRes = await fetch(`${baseUrl}/api/v1/governance/override`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        decisionId: seededDecision.id,
        overrideDecision: "CONDITIONAL",
        reason: "ok",
      }),
    });
    assert.equal(shortReasonRes.status, 400);

    // 6. Owner override succeeds & logs DECISION_OVERRIDDEN audit event
    const validOverride = await fetch(`${baseUrl}/api/v1/governance/override`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        decisionId: seededDecision.id,
        overrideDecision: "CONDITIONAL",
        reason: "Human panel remediation controls verified",
      }),
    });
    assert.equal(validOverride.status, 200);

    // 7. Owner weights update succeeds & logs WEIGHTS_UPDATED
    const validWeights = await fetch(`${baseUrl}/api/v1/weights`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        utilitarian: 0.2,
        deontological: 0.35,
        virtue: 0.15,
        care: 0.15,
        context: 0.15,
      }),
    });
    assert.equal(validWeights.status, 200);

    // 8. Verify audit trail contains both events
    const auditRes = await fetch(`${baseUrl}/api/v1/audit`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      data: { events: Array<{ eventType: string }> };
    };
    const types = auditJson.data.events.map((e) => e.eventType);
    assert.ok(types.includes("DECISION_OVERRIDDEN"));
    assert.ok(types.includes("WEIGHTS_UPDATED"));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});
