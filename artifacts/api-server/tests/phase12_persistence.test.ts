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

function makeTempDbFile() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-phase12-test-"));
  const dbPath = path.join(tempDir, "phase12.sqlite");
  const conn = createDatabaseConnection(dbPath);
  const mig = runAdditiveMigrations(conn.sqlite);
  return {
    dbPath,
    conn,
    mig,
    cleanup: () => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected set-cookie header");
  return raw.split(";")[0];
}

test("phase 12: risk and fairness persistence across reload, workspace isolation, RBAC & audit trail", async () => {
  const { dbPath, conn, mig, cleanup } = makeTempDbFile();
  assert.ok(mig.applied.includes("0003_phase12_risk_fairness_persistence.sql"));

  const app1 = createApp({
    config: makeTestConfig(),
    database: conn,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
  });

  const server1 = http.createServer(app1);
  await new Promise<void>((resolve) => server1.listen(0, "127.0.0.1", () => resolve()));

  let ownerCookie = "";
  let wsId = 0;
  let createdRiskId = 0;
  let createdEvalId = 0;

  try {
    const port1 = (server1.address() as AddressInfo).port;
    const baseUrl1 = `http://127.0.0.1:${port1}`;

    // 1. Setup owner
    const setupRes = await fetch(`${baseUrl1}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p12-owner@aece.local",
        displayName: "Phase 12 Owner",
        password: "StrongPassword123",
        workspaceName: "Phase 12 Lab",
      }),
    });
    assert.equal(setupRes.status, 201);
    ownerCookie = extractCookieHeader(setupRes);
    const setupJson = (await setupRes.json()) as { data: { activeWorkspaceId: number } };
    wsId = setupJson.data.activeWorkspaceId;

    // 2. Register second isolated user + viewer in workspace 1
    const otherUserRes = await fetch(`${baseUrl1}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "other@aece.local",
        displayName: "Other User",
        password: "StrongPassword123",
        workspaceName: "Isolated Beta",
      }),
    });
    assert.equal(otherUserRes.status, 201);
    const otherCookie = extractCookieHeader(otherUserRes);

    const viewerReg = await fetch(`${baseUrl1}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p12-viewer@aece.local",
        displayName: "Viewer P12",
        password: "StrongPassword123",
      }),
    });
    const viewerCookie = extractCookieHeader(viewerReg);
    const viewerJson = (await viewerReg.json()) as { data: { user: { id: number } } };
    conn.sqlite
      .prepare(
        "INSERT INTO workspace_members (workspace_id, user_id, role, created_at) VALUES (?, ?, 'viewer', ?)",
      )
      .run(wsId, viewerJson.data.user.id, Date.now());

    // 3. Invalid likelihood/impact rejected (400)
    const badRiskRes = await fetch(`${baseUrl1}/api/v1/risks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        title: "Invalid scale test",
        category: "Safety",
        likelihood: 7,
        impact: 5,
        ownerName: "Lead",
        mitigationPlan: "Control plan",
      }),
    });
    assert.equal(badRiskRes.status, 400);

    // 4. Create valid catastrophic low-probability risk
    const riskRes = await fetch(`${baseUrl1}/api/v1/risks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        title: "Pediatric dosing outlier hazard",
        description: "Rare miscalibration on edge weight ranges",
        category: "Safety",
        nistFunction: "MAP",
        likelihood: 1,
        impact: 5,
        residualLikelihood: 1,
        residualImpact: 5,
        ownerName: "Clinical Safety Officer",
        evidenceRefs: ["Clinical stress test v3"],
        mitigationPlan: "Hard guardrail escalation for age < 12",
      }),
    });
    assert.equal(riskRes.status, 201);
    const riskJson = (await riskRes.json()) as {
      data: { id: number; inherentScore: number; residualSeverity: string };
    };
    createdRiskId = riskJson.data.id;
    assert.equal(riskJson.data.inherentScore, 5);
    assert.equal(riskJson.data.residualSeverity, "SEVERE_LOW_PROBABILITY");

    // 5. Viewer cannot update or delete risk (403)
    const viewerPatch = await fetch(`${baseUrl1}/api/v1/risks/${createdRiskId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: viewerCookie,
        "x-workspace-id": String(wsId),
      },
      body: JSON.stringify({ status: "MITIGATED" }),
    });
    assert.equal(viewerPatch.status, 403);

    // 6. Owner updates status -> emits RISK_STATUS_CHANGED
    const ownerPatch = await fetch(`${baseUrl1}/api/v1/risks/${createdRiskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    assert.equal(ownerPatch.status, 200);

    // 7. Cross-workspace user cannot read risk (403)
    const crossRisk = await fetch(`${baseUrl1}/api/v1/risks/${createdRiskId}`, {
      headers: { Cookie: otherCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(crossRisk.status, 403);

    // 8. Invalid fairness evaluation payload rejected (400)
    const badFairness = await fetch(`${baseUrl1}/api/v1/fairness/evaluations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        datasetName: "hiring.csv",
        evaluationName: "Bad metric check",
        protectedAttribute: "group",
        positiveOutcomeLabel: "1",
        referenceGroup: "GroupA",
        comparisonConvention: "max-min",
        totalRows: 10,
        evaluatedRows: 10,
        groupResults: [], // invalid: empty
        demographicParityDifference: 2.5, // invalid: > 1
        disparateImpactRatio: 0.5,
        methodologyVersion: "", // invalid: missing
        scopeLimitations: [],
      }),
    });
    assert.equal(badFairness.status, 400);

    // 9. Save valid derived fairness evaluation
    const fairRes = await fetch(`${baseUrl1}/api/v1/fairness/evaluations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        datasetName: "hiring_2026.csv",
        evaluationName: "Q4 Screening Parity Audit",
        protectedAttribute: "group",
        positiveOutcomeLabel: "1",
        referenceGroup: "GroupA",
        comparisonConvention: "DP Diff = max(rate) - min(rate); DI Ratio = min/max",
        totalRows: 100,
        evaluatedRows: 98,
        excludedMissingGroupRows: 1,
        excludedMissingOutcomeRows: 1,
        groupResults: [
          {
            group: "GroupA",
            eligibleCount: 50,
            positiveCount: 40,
            selectionRate: 0.8,
            selectionRatePct: 80,
            diffFromReference: 0,
            ratioToReference: 1,
            smallSample: false,
            unreliableSample: false,
          },
          {
            group: "GroupB",
            eligibleCount: 48,
            positiveCount: 24,
            selectionRate: 0.5,
            selectionRatePct: 50,
            diffFromReference: -0.3,
            ratioToReference: 0.625,
            smallSample: false,
            unreliableSample: false,
          },
        ],
        demographicParityDifference: 0.3,
        disparateImpactRatio: 0.625,
        hasSmallSampleWarning: false,
        methodologyVersion: "aece-fairness-v1.0",
        scopeLimitations: ["Demographic parity alone does not prove legal compliance."],
      }),
    });
    assert.equal(fairRes.status, 201);
    const fairJson = (await fairRes.json()) as { data: { id: number } };
    createdEvalId = fairJson.data.id;

    // 10. Cross-workspace isolation on fairness evaluations
    const crossFair = await fetch(`${baseUrl1}/api/v1/fairness/evaluations/${createdEvalId}`, {
      headers: { Cookie: otherCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(crossFair.status, 403);

    // 11. Verify audit events exist
    const auditRes = await fetch(`${baseUrl1}/api/v1/audit`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      data: { events: Array<{ eventType: string }> };
    };
    const types = auditJson.data.events.map((e) => e.eventType);
    assert.ok(types.includes("RISK_CREATED"));
    assert.ok(types.includes("RISK_STATUS_CHANGED"));
    assert.ok(types.includes("FAIRNESS_EVALUATION_SAVED"));
  } finally {
    await new Promise<void>((resolve) => server1.close(() => resolve()));
    conn.close();
  }

  // 12. Simulate server restart / reload against the same SQLite DB file
  const conn2 = createDatabaseConnection(dbPath);
  const app2 = createApp({
    config: makeTestConfig(),
    database: conn2,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
  });
  const server2 = http.createServer(app2);
  await new Promise<void>((resolve) => server2.listen(0, "127.0.0.1", () => resolve()));

  try {
    const port2 = (server2.address() as AddressInfo).port;
    const baseUrl2 = `http://127.0.0.1:${port2}`;

    const risksAfterRestart = await fetch(`${baseUrl2}/api/v1/risks`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(risksAfterRestart.status, 200);
    const risksList = (await risksAfterRestart.json()) as {
      data: { risks: Array<{ id: number; status: string }> };
    };
    assert.ok(risksList.data.risks.some((r) => r.id === createdRiskId && r.status === "IN_PROGRESS"));

    const evalAfterRestart = await fetch(`${baseUrl2}/api/v1/fairness/evaluations/${createdEvalId}`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(evalAfterRestart.status, 200);
    const evalData = (await evalAfterRestart.json()) as {
      data: { methodologyVersion: string; demographicParityDifference: number };
    };
    assert.equal(evalData.data.methodologyVersion, "aece-fairness-v1.0");
    assert.equal(evalData.data.demographicParityDifference, 0.3);
  } finally {
    await new Promise<void>((resolve) => server2.close(() => resolve()));
    conn2.close();
    cleanup();
  }
});
