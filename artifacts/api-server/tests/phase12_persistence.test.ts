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

function makeTestConfig(pgliteDataDir: string): AppConfig {
  return {
    nodeEnv: "test",
    isProduction: false,
    port: 0,
    logLevel: "silent",
    corsOrigins: ["http://localhost:5173"],
    requestBodyLimit: "1mb",
    database: {
      pgliteDataDir,
      pgPoolMax: 5,
    },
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

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected set-cookie header");
  return raw.split(";")[0];
}

test("phase 12: risk and fairness persistence across reload, workspace isolation, RBAC & audit trail", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-phase12-pg-"));
  const pgliteDir = path.join(tempDir, "pgdata");

  const conn1 = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: pgliteDir });
  const mig = await runAdditiveMigrations(conn1);
  assert.ok(mig.applied.includes("0003_pg_risk_fairness_persistence.sql"));

  const app1 = createApp({
    config: makeTestConfig(pgliteDir),
    database: conn1,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
    serveFrontend: false,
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

    const addViewerRes = await fetch(`${baseUrl1}/api/v1/workspaces/${wsId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ email: "p12-viewer@aece.local", role: "viewer" }),
    });
    assert.equal(addViewerRes.status, 201);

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

    const ownerPatch = await fetch(`${baseUrl1}/api/v1/risks/${createdRiskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    assert.equal(ownerPatch.status, 200);

    const crossRisk = await fetch(`${baseUrl1}/api/v1/risks/${createdRiskId}`, {
      headers: { Cookie: otherCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(crossRisk.status, 403);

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
        groupResults: [],
        demographicParityDifference: 2.5,
        disparateImpactRatio: 0.5,
        methodologyVersion: "",
        scopeLimitations: [],
      }),
    });
    assert.equal(badFairness.status, 400);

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

    const crossFair = await fetch(`${baseUrl1}/api/v1/fairness/evaluations/${createdEvalId}`, {
      headers: { Cookie: otherCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(crossFair.status, 403);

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
    await conn1.close();
  }

  // Simulate server restart / reload against the same persistent PGlite directory
  const conn2 = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: pgliteDir });
  const app2 = createApp({
    config: makeTestConfig(pgliteDir),
    database: conn2,
    aiFetch: async () => {
      throw new TypeError("ECONNREFUSED");
    },
    enableHttpLogging: false,
    serveFrontend: false,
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
    await conn2.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
