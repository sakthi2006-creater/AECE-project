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
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-phase13-test-"));
  const dbPath = path.join(tempDir, "phase13.sqlite");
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

test("phase 13: deterministic simulation and research experiment engines, persistence, RBAC & audit trail", async () => {
  const { dbPath, conn, mig, cleanup } = makeTempDbFile();
  assert.ok(mig.applied.includes("0004_phase13_simulation_research_engines.sql"));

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
  let simId = 0;
  let expId = 0;
  let firstExpHash = "";

  try {
    const port1 = (server1.address() as AddressInfo).port;
    const baseUrl1 = `http://127.0.0.1:${port1}`;

    // 1. Setup owner
    const setupRes = await fetch(`${baseUrl1}/api/v1/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p13-owner@aece.local",
        displayName: "Phase 13 Owner",
        password: "StrongPassword123",
        workspaceName: "Phase 13 Lab",
      }),
    });
    assert.equal(setupRes.status, 201);
    ownerCookie = extractCookieHeader(setupRes);
    const setupJson = (await setupRes.json()) as { data: { activeWorkspaceId: number } };
    wsId = setupJson.data.activeWorkspaceId;

    // 2. Register isolated user + viewer
    const otherRes = await fetch(`${baseUrl1}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p13-other@aece.local",
        displayName: "Other User",
        password: "StrongPassword123",
      }),
    });
    const otherCookie = extractCookieHeader(otherRes);

    const viewerReg = await fetch(`${baseUrl1}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p13-viewer@aece.local",
        displayName: "Viewer User",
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

    // 3. Invalid simulation config rejected (400)
    const badSim = await fetch(`${baseUrl1}/api/v1/simulations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        name: "X", // too short
        description: "short",
        decisionContext: "",
        stakeholders: [],
      }),
    });
    assert.equal(badSim.status, 400);

    // 4. Create valid simulation scenario with variation & multiple perspectives
    const simRes = await fetch(`${baseUrl1}/api/v1/simulations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        name: "Automated ER Triage Deferral Simulation",
        description:
          "Automated model proposes delaying non-critical elderly patient intake without consent under surge load.",
        decisionContext: "Hospital Emergency Department",
        mode: "ai",
        decisionOwner: "Clinical Ethics Director",
        benefits: "Reduces high-trauma waiting time by 15%",
        potentialHarms: "Delayed care risk for elderly patients",
        stakeholders: ["elderly patients", "attending clinicians"],
        evidence: [],
        selectedFrameworks: ["utilitarian", "deontological", "virtue", "care", "context"],
        assumptions: ["Surge demand exceeds baseline beds by 40%"],
        perspectives: ["decision-maker", "vulnerable-advocate", "rights-reviewer", "risk-assessor"],
        variations: [
          {
            key: "with-safeguards",
            label: "With Clinician Sign-Off & Evidence",
            safeguardsOverride: "Mandatory attending physician review and explicit consent",
            evidenceAdded: ["Clinical surge triage validation protocol"],
          },
        ],
      }),
    });
    assert.equal(simRes.status, 201);
    const simJson = (await simRes.json()) as { data: { id: number } };
    simId = simJson.data.id;

    // 5. Viewer cannot execute simulation (403)
    const viewerExecSim = await fetch(`${baseUrl1}/api/v1/simulations/${simId}/execute`, {
      method: "POST",
      headers: { Cookie: viewerCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(viewerExecSim.status, 403);

    // 6. Execute simulation twice -> identical deterministic results
    const exec1 = await fetch(`${baseUrl1}/api/v1/simulations/${simId}/execute`, {
      method: "POST",
      headers: { Cookie: ownerCookie },
    });
    assert.equal(exec1.status, 201);
    const exec1Json = (await exec1.json()) as {
      data: {
        runs: Array<{
          results: Array<{
            variantKey: string;
            compositeScore: number;
            verdict: string;
            perspectives: unknown[];
          }>;
        }>;
      };
    };

    const exec2 = await fetch(`${baseUrl1}/api/v1/simulations/${simId}/execute`, {
      method: "POST",
      headers: { Cookie: ownerCookie },
    });
    assert.equal(exec2.status, 201);
    const exec2Json = (await exec2.json()) as typeof exec1Json;

    const r1Base = exec1Json.data.runs[0].results.find((r) => r.variantKey === "baseline")!;
    const r2Base = exec2Json.data.runs[0].results.find((r) => r.variantKey === "baseline")!;
    const r1Var = exec1Json.data.runs[0].results.find((r) => r.variantKey === "with-safeguards")!;
    assert.equal(r1Base.compositeScore, r2Base.compositeScore);
    assert.equal(r1Base.verdict, r2Base.verdict);
    assert.equal(r1Base.perspectives.length, 4);
    assert.ok(r1Var.compositeScore > r1Base.compositeScore, "Adding safeguards + evidence should improve score vs baseline");

    // 7. Cross-workspace user blocked on simulation results (403)
    const crossSim = await fetch(`${baseUrl1}/api/v1/simulations/${simId}/results`, {
      headers: { Cookie: otherCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(crossSim.status, 403);

    // 8. Create Research Project & Experiment
    const projRes = await fetch(`${baseUrl1}/api/v1/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ name: "Sensitivity Research Project", domain: "Healthcare" }),
    });
    const projJson = (await projRes.json()) as { data: { id: number } };

    // Invalid experiment rejected (400)
    const badExp = await fetch(`${baseUrl1}/api/v1/experiments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        name: "Bad",
        researchQuestion: "?",
        hypothesis: "?",
        baselineScenario: { title: "x", description: "short" },
        methodologyNotes: "?",
      }),
    });
    assert.equal(badExp.status, 400);

    const expRes = await fetch(`${baseUrl1}/api/v1/experiments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        projectId: projJson.data.id,
        name: "Deontological Weight & Evidence Sensitivity Study",
        researchQuestion: "How do Deontological weight shifts and evidence removal affect verdicts?",
        hypothesis: "Higher Deontological weight lowers scores under undisclosed tracking scenarios.",
        baselineScenario: {
          mode: "ai",
          title: "Biometric screening check",
          description:
            "Automated biometric screening checks warehouse staff without consent for shift logging.",
          context: "Logistics",
          decisionOwner: "Site Director",
          stakeholders: ["warehouse workers"],
          benefits: "Faster shift handoff",
          potentialHarms: "Privacy intrusion",
          evidence: ["Pilot Q3 benchmark"],
          alternatives: ["Standard badge check"],
          safeguards: "30-day data retention limit",
        },
        selectedFrameworks: ["utilitarian", "deontological", "virtue", "care", "context"],
        controlledVariables: ["fixed scenario text"],
        variations: [
          {
            key: "deon-60",
            kind: "weight_sensitivity",
            label: "Deontological 0.60 Sensitivity",
            weightOverrides: { utilitarian: 0.1, deontological: 0.6, virtue: 0.1, care: 0.1, context: 0.1 },
          },
          {
            key: "drop-evidence",
            kind: "evidence_sensitivity",
            label: "Zero Supporting Evidence",
            evidenceOverride: [],
          },
        ],
        methodologyNotes: "Deterministic sensitivity sweep using AECE v2 rubric.",
      }),
    });
    assert.equal(expRes.status, 201);
    const expJson = (await expRes.json()) as { data: { id: number } };
    expId = expJson.data.id;

    // 9. Viewer cannot execute experiment (403)
    const viewerExecExp = await fetch(`${baseUrl1}/api/v1/experiments/${expId}/execute`, {
      method: "POST",
      headers: { Cookie: viewerCookie, "x-workspace-id": String(wsId) },
    });
    assert.equal(viewerExecExp.status, 403);

    // 10. Execute experiment twice -> identical repeatabilityHash
    const expExec1 = await fetch(`${baseUrl1}/api/v1/experiments/${expId}/execute`, {
      method: "POST",
      headers: { Cookie: ownerCookie },
    });
    assert.equal(expExec1.status, 201);
    const expExec1Json = (await expExec1.json()) as {
      data: { runs: Array<{ repeatabilityHash: string; cases: unknown[] }> };
    };
    firstExpHash = expExec1Json.data.runs[0].repeatabilityHash;
    assert.equal(expExec1Json.data.runs[0].cases.length, 3);

    const expExec2 = await fetch(`${baseUrl1}/api/v1/experiments/${expId}/execute`, {
      method: "POST",
      headers: { Cookie: ownerCookie },
    });
    assert.equal(expExec2.status, 201);
    const expExec2Json = (await expExec2.json()) as typeof expExec1Json;
    assert.equal(expExec2Json.data.runs[0].repeatabilityHash, firstExpHash);

    // 11. Audit trail contains simulation and experiment events
    const auditRes = await fetch(`${baseUrl1}/api/v1/audit`, {
      headers: { Cookie: ownerCookie },
    });
    const auditJson = (await auditRes.json()) as {
      data: { events: Array<{ eventType: string }> };
    };
    const types = auditJson.data.events.map((e) => e.eventType);
    assert.ok(types.includes("SIMULATION_SCENARIO_CREATED"));
    assert.ok(types.includes("SIMULATION_EXECUTED"));
    assert.ok(types.includes("EXPERIMENT_CREATED"));
    assert.ok(types.includes("EXPERIMENT_EXECUTED"));
  } finally {
    await new Promise<void>((resolve) => server1.close(() => resolve()));
    conn.close();
  }

  // 12. Verify persistence across server restart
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

    const simResults = await fetch(`${baseUrl2}/api/v1/simulations/${simId}/results`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(simResults.status, 200);
    const simResultsJson = (await simResults.json()) as { data: { runs: unknown[] } };
    assert.equal(simResultsJson.data.runs.length, 2);

    const expResults = await fetch(`${baseUrl2}/api/v1/experiments/${expId}/results`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(expResults.status, 200);
    const expResultsJson = (await expResults.json()) as {
      data: { runs: Array<{ repeatabilityHash: string }> };
    };
    assert.equal(expResultsJson.data.runs.length, 2);
    assert.equal(expResultsJson.data.runs[0].repeatabilityHash, firstExpHash);
  } finally {
    await new Promise<void>((resolve) => server2.close(() => resolve()));
    conn2.close();
    cleanup();
  }
});
