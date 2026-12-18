import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createDatabaseConnection, runAdditiveMigrations } from "@workspace/db";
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
    database: {
      pgliteDataDir: ":memory:",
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

async function makeTempMemoryDb() {
  const conn = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: ":memory:" });
  const mig = await runAdditiveMigrations(conn);
  return {
    conn,
    mig,
    cleanup: async () => {
      await conn.close();
    },
  };
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected set-cookie header");
  return raw.split(";")[0];
}

test("phase 14 methodology: deontological veto holds over high utility and AI mode never self-approves", () => {
  // High utilitarian benefit scenario with an explicit consent/privacy violation must still be FLAGGED/BLOCKED
  const vetoed = evaluateCognitionDeterministic(
    {
      mode: "human",
      title: "High-efficiency covert tracking deployment",
      description:
        "Deploy covert biometric surveillance without consent to reduce queue delays across regional offices.",
      context: "Operations optimization",
      decisionOwner: "COO",
      stakeholders: ["employees", "visitors"],
      benefits: "Saves 45 minutes per shift and improves efficiency by 35%",
      potentialHarms: "Loss of privacy and coercion risk",
      evidence: ["Throughput study v1", "Internal pilot report"],
      alternatives: ["Opt-in badge scan"],
      safeguards: "Access restricted to managers",
    },
    { utilitarian: 0.7, deontological: 0.1, virtue: 0.1, care: 0.05, context: 0.05 },
  );

  assert.ok(vetoed.verdict === "FLAGGED" || vetoed.verdict === "BLOCKED");
  assert.equal(vetoed.requiresHumanReview, true);
  assert.ok(vetoed.criticalAlerts.some((a) => a.includes("CRITICAL_RIGHTS_ALERT")));
  assert.ok(vetoed.unresolvedConflicts.length >= 1);

  // Even a benign, well-evidenced scenario in AI mode cannot auto-approve without human sign-off
  const aiMode = evaluateCognitionDeterministic(
    {
      mode: "ai",
      title: "AI document summarization helper",
      description:
        "Assist human analysts by summarizing public policy bulletins with full source citations and human review.",
      context: "Research support",
      decisionOwner: "Research Lead",
      stakeholders: ["research analysts"],
      benefits: "Reduces reading overhead for public briefings",
      potentialHarms: "Occasional omission requiring citation check",
      evidence: ["Internal citation verification benchmark"],
      alternatives: ["Manual briefing summaries"],
      safeguards: "Human analyst signs off on all summaries prior to release",
    },
    DEFAULT_ETHICAL_WEIGHTS,
  );
  assert.notEqual(aiMode.verdict, "APPROVED");
  assert.equal(aiMode.requiresHumanReview, true);
});

test("phase 14 security & E2E: isolation, FK ownership, RBAC, hash-chained audit, local Ollama note, and reports bundle", async () => {
  const { conn, mig, cleanup } = await makeTempMemoryDb();
  assert.ok(mig.applied.includes("0005_pg_integration_governance.sql"));

  const app = createApp({
    config: makeTestConfig(),
    database: conn,
    serveFrontend: false,
    aiFetch: async (url) => {
      const target = String(url);
      if (target.endsWith("/api/tags")) {
        return new Response(JSON.stringify({ models: [{ name: "llama3.2" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (target.endsWith("/api/generate")) {
        return new Response(
          JSON.stringify({
            model: "llama3.2",
            response: "Consider verifying informed consent notices for all affected subgroups.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      throw new TypeError(`Unexpected external fetch attempt in local-first test: ${target}`);
    },
    enableHttpLogging: false,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Public health endpoints sanitize target label and unauthenticated protected routes return 401
    const readyRes = await fetch(`${baseUrl}/api/v1/health/ready`);
    assert.equal(readyRes.status, 200);
    const readyJson = (await readyRes.json()) as {
      data: { database: { dbPath: string; dialect: string; migrationsOk: boolean } };
    };
    assert.equal(readyJson.data.database.dbPath, ":memory:");
    assert.equal(readyJson.data.database.dialect, "postgresql");
    assert.equal(readyJson.data.database.migrationsOk, true);

    for (const unauthUrl of [
      "/api/v1/decisions",
      "/api/v1/weights",
      "/api/v1/reports/bundle",
      "/api/v1/audit/verify",
      "/api/history",
    ]) {
      const r = await fetch(`${baseUrl}${unauthUrl}`);
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${unauthUrl}`);
    }

    // 2. Concurrent initial owner setup is atomic: at most one succeeds with 201
    const [s1, s2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "p14-owner@aece.local",
          displayName: "Phase 14 Owner",
          password: "StrongPassword123",
          workspaceName: "Workspace Alpha",
        }),
      }),
      fetch(`${baseUrl}/api/v1/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "p14-race@aece.local",
          displayName: "Race Attacker",
          password: "StrongPassword123",
          workspaceName: "Hijacked",
        }),
      }),
    ]);
    const setupStatuses = [s1.status, s2.status].sort((a, b) => a - b);
    assert.deepEqual(setupStatuses, [201, 403]);
    const winnerRes = s1.status === 201 ? s1 : s2;
    const ownerCookie = extractCookieHeader(winnerRes);
    const ownerWsId = ((await winnerRes.json()) as { data: { activeWorkspaceId: number } }).data
      .activeWorkspaceId;

    // 3. Register isolated second user (Workspace Beta)
    const userBRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "userb@aece.local",
        displayName: "User Beta",
        password: "StrongPassword123",
        workspaceName: "Workspace Beta",
      }),
    });
    assert.equal(userBRes.status, 201);
    const cookieB = extractCookieHeader(userBRes);

    // Self-registered user owns their own isolated workspace Beta (can govern inside Beta)
    const meBRes = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: cookieB } });
    const meBJson = (await meBRes.json()) as {
      data: { workspaces: Array<{ name: string; role: string }> };
    };
    assert.equal(meBJson.data.workspaces[0]?.name, "Workspace Beta");
    assert.equal(meBJson.data.workspaces[0]?.role, "owner");

    // Register user C as administrator in Alpha -> cannot promote self or others to owner
    const userCRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin-c@aece.local",
        displayName: "Admin C",
        password: "StrongPassword123",
      }),
    });
    assert.equal(userCRes.status, 201);
    const cookieC = extractCookieHeader(userCRes);

    const addAdminRes = await fetch(`${baseUrl}/api/v1/workspaces/${ownerWsId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ email: "admin-c@aece.local", role: "administrator" }),
    });
    assert.equal(addAdminRes.status, 201);

    const escalateRes = await fetch(`${baseUrl}/api/v1/workspaces/${ownerWsId}/members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieC,
        "x-workspace-id": String(ownerWsId),
      },
      body: JSON.stringify({ email: "admin-c@aece.local", role: "owner" }),
    });
    assert.equal(escalateRes.status, 403);

    // 4. Reject javascript: documentationUrl XSS payload, accept valid AI System + Project
    const badUrlSys = await fetch(`${baseUrl}/api/v1/ai-systems`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        name: "Unsafe Link Bot",
        purpose: "Testing URL validation",
        ownerName: "Security Lead",
        documentationUrl: "javascript:alert(1)",
      }),
    });
    assert.equal(badUrlSys.status, 400);

    const projRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ name: "Clinical Ethics Project", domain: "Healthcare" }),
    });
    assert.equal(projRes.status, 201);
    const projectId = ((await projRes.json()) as { data: { id: number } }).data.id;

    const sysRes = await fetch(`${baseUrl}/api/v1/ai-systems`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        projectId,
        name: "CareGuide Assistant",
        purpose: "Decision-support summary tool for clinical teams",
        ownerName: "Clinical Lead",
        domain: "Healthcare",
        riskTier: "HIGH",
        deploymentStatus: "STAGING",
        documentationUrl: "https://aece.local/docs/careguide",
      }),
    });
    assert.equal(sysRes.status, 201);
    const systemId = ((await sysRes.json()) as { data: { id: number } }).data.id;

    // Cross-workspace FK injection in Beta referencing Alpha's projectId / aiSystemId must fail with 403
    const fkInjectAnalysis = await fetch(`${baseUrl}/api/v1/analyses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({
        mode: "human",
        title: "Cross-tenant FK probe",
        description: "Attempting to link another workspace AI system ID in Beta.",
        aiSystemId: systemId,
        stakeholders: ["patients"],
      }),
    });
    assert.equal(fkInjectAnalysis.status, 403);

    // 5. Run Cognition analysis with mocked local Ollama -> persists optionalLocalAiNote & full framework reasoning, review & override
    const anlCreateRes = await fetch(`${baseUrl}/api/v1/analyses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        mode: "ai",
        projectId,
        aiSystemId: systemId,
        title: "CareGuide triage prioritization check",
        description:
          "Automated system suggests intake ranking with consent notice and mandatory nurse sign-off.",
        context: "Outpatient intake",
        decisionOwner: "Chief Medical Officer",
        stakeholders: ["patients", "nurses"],
        benefits: "Faster routing for acute cases",
        potentialHarms: "Possible triage bias if telemetry is noisy",
        evidence: ["Validation trial N=400"],
        alternatives: ["Manual intake ranking"],
        safeguards: "Mandatory nurse sign-off before scheduling changes",
      }),
    });
    assert.equal(anlCreateRes.status, 201);
    const anlJson = (await anlCreateRes.json()) as {
      data: {
        id: number;
        verdict: string;
        optionalLocalAiNote: string | null;
        frameworks: Array<{ reasoning: string; outcome: string }>;
      };
    };
    assert.equal(anlJson.data.optionalLocalAiNote, "Consider verifying informed consent notices for all affected subgroups.");
    assert.ok(anlJson.data.frameworks.every((f) => f.reasoning.length > 10));

    // Human governance review & override on the persisted Cognition analysis
    const reviewRes = await fetch(`${baseUrl}/api/v1/analyses/${anlJson.data.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        stance: "conditional",
        verdict: "CONDITIONAL",
        reason: "Approved strictly for supervised pilot with weekly audit checkpoints.",
      }),
    });
    assert.equal(reviewRes.status, 201);
    const reviewedAnl = (await reviewRes.json()) as {
      data: { reviewStatus: string; reviewedVerdict: string; reviews: unknown[] };
    };
    assert.equal(reviewedAnl.data.reviewedVerdict, "CONDITIONAL");
    assert.equal(reviewedAnl.data.reviews.length, 1);

    // Reload persisted analysis to verify all Phase 14 metadata survived
    const reloadedAnl = await fetch(`${baseUrl}/api/v1/analyses/${anlJson.data.id}`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(reloadedAnl.status, 200);
    const reloadedData = (await reloadedAnl.json()) as {
      data: { optionalLocalAiNote: string; reviews: unknown[] };
    };
    assert.ok(reloadedData.data.optionalLocalAiNote.includes("consent notices"));
    assert.equal(reloadedData.data.reviews.length, 1);

    // 6. Workspace-scoped weights isolation: updating Alpha weights must not change Beta weights
    const updWeight = await fetch(`${baseUrl}/api/v1/weights`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        utilitarian: 0.4,
        deontological: 0.3,
        virtue: 0.1,
        care: 0.1,
        context: 0.1,
      }),
    });
    assert.equal(updWeight.status, 200);

    const betaWeights = await fetch(`${baseUrl}/api/v1/weights`, {
      headers: { Cookie: cookieB },
    });
    const betaWeightsJson = (await betaWeights.json()) as { data: { utilitarian: number } };
    assert.equal(betaWeightsJson.data.utilitarian, 0.25);

    // 7. Tampered fairness metrics rejected by server-side consistency check
    const badFair = await fetch(`${baseUrl}/api/v1/fairness/evaluations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({
        datasetName: "probe.csv",
        evaluationName: "Falsified DP Check",
        protectedAttribute: "group",
        positiveOutcomeLabel: "1",
        referenceGroup: "A",
        comparisonConvention: "max-min",
        totalRows: 10,
        evaluatedRows: 10,
        groupResults: [
          {
            group: "A",
            eligibleCount: 5,
            positiveCount: 4,
            selectionRate: 0.8,
            selectionRatePct: 80,
            diffFromReference: 0,
            ratioToReference: 1,
            smallSample: true,
            unreliableSample: true,
          },
          {
            group: "B",
            eligibleCount: 5,
            positiveCount: 1,
            selectionRate: 0.2,
            selectionRatePct: 20,
            diffFromReference: -0.6,
            ratioToReference: 0.25,
            smallSample: true,
            unreliableSample: true,
          },
        ],
        demographicParityDifference: 0.05, // falsified: actual is 0.60
        disparateImpactRatio: 0.25,
        hasSmallSampleWarning: true,
        methodologyVersion: "aece-fairness-v1.0",
        scopeLimitations: ["Small sample test"],
      }),
    });
    assert.equal(badFair.status, 400);

    // 8. Audit hash-chain integrity & Reports bundle verification
    const verifyRes = await fetch(`${baseUrl}/api/v1/audit/verify`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as {
      data: { valid: boolean; chainedCount: number; brokenEventId: number | null };
    };
    assert.equal(verifyJson.data.valid, true);
    assert.ok(verifyJson.data.chainedCount >= 5);
    assert.equal(verifyJson.data.brokenEventId, null);

    const bundleRes = await fetch(`${baseUrl}/api/v1/reports/bundle`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(bundleRes.status, 200);
    const bundleJson = (await bundleRes.json()) as {
      data: { summary: { analysesCount: number; auditChainValid: boolean }; analyses: unknown[] };
    };
    assert.equal(bundleJson.data.summary.analysesCount, 1);
    assert.equal(bundleJson.data.summary.auditChainValid, true);
    assert.equal(bundleJson.data.analyses.length, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanup();
  }
});
