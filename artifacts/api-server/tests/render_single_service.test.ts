import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { createDatabaseConnection, runAdditiveMigrations } from "@workspace/db";
import { loadConfig, ConfigurationError, type AppConfig } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { closeWebSocket, setupWebSocket } from "../src/lib/websocket.js";

function extractCookiePair(res: Response): { rawHeader: string; pair: string } {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected set-cookie header");
  return { rawHeader: raw, pair: raw.split(";")[0] };
}

test("render config: supports RENDER_EXTERNAL_URL, DATABASE_URL, AI_PROVIDER=disabled, and strict production validation", () => {
  const renderCfg = loadConfig({
    NODE_ENV: "production",
    PORT: "10000",
    RENDER_EXTERNAL_URL: "https://aece-project.onrender.com/",
    DATABASE_URL: "postgresql://user:pass@ep-demo-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require",
    AI_PROVIDER: "disabled",
    CLOUD_AI_ENABLED: "false",
  });

  assert.equal(renderCfg.isProduction, true);
  assert.equal(renderCfg.port, 10000);
  assert.deepEqual(renderCfg.corsOrigins, ["https://aece-project.onrender.com"]);
  assert.ok(renderCfg.database.databaseUrl?.includes("neon.tech"));
  assert.equal(renderCfg.ai.provider, "disabled");

  // Missing CORS_ORIGIN/RENDER_EXTERNAL_URL fails
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        PORT: "10000",
        DATABASE_URL: "postgresql://user:pass@ep-demo.neon.tech/neondb",
      }),
    ConfigurationError,
  );

  // Missing DATABASE_URL in production fails fast
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        PORT: "10000",
        RENDER_EXTERNAL_URL: "https://aece-project.onrender.com",
      }),
    ConfigurationError,
  );
});

test("render single-service: serves Vite SPA static assets, guards /api & /ws, sets Secure cookies, and runs deterministic cognition with AI_PROVIDER=disabled", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "aece-render-test-"));
  const frontendDir = path.join(tempDir, "dist", "public");
  fs.mkdirSync(path.join(frontendDir, "assets"), { recursive: true });
  fs.writeFileSync(
    path.join(frontendDir, "index.html"),
    "<!DOCTYPE html><html><body><div id=\"root\">AECE_SPA_SHELL</div></body></html>",
    "utf-8",
  );
  fs.writeFileSync(
    path.join(frontendDir, "assets", "app.js"),
    "window.__AECE_ASSET__ = true;",
    "utf-8",
  );

  const conn = await createDatabaseConnection({ nodeEnv: "test", pgliteDataDir: ":memory:" });
  const mig = await runAdditiveMigrations(conn);
  assert.ok(mig.applied.includes("0005_pg_integration_governance.sql"));

  const config: AppConfig = loadConfig({
    NODE_ENV: "production",
    PORT: "10000",
    RENDER_EXTERNAL_URL: "https://aece-project.onrender.com",
    DATABASE_URL: "postgresql://user:pass@ep-demo-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require",
    AI_PROVIDER: "disabled",
    CLOUD_AI_ENABLED: "false",
    LOG_LEVEL: "silent",
  });

  const app = createApp({
    config,
    database: conn,
    frontendDistDir: frontendDir,
    enableHttpLogging: false,
  });
  assert.equal(app.get("aeceFrontendServed"), true);

  const server = http.createServer(app);
  setupWebSocket(server, app.get("aeceAuthService"));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.ok((rootRes.headers.get("content-type") ?? "").includes("text/html"));
    assert.ok((await rootRes.text()).includes("AECE_SPA_SHELL"));

    for (const spaPath of ["/cognition", "/systems/2", "/audit", "/governance"]) {
      const spaRes = await fetch(`${baseUrl}${spaPath}`);
      assert.equal(spaRes.status, 200, `Expected SPA fallback 200 for ${spaPath}`);
      assert.ok((await spaRes.text()).includes("AECE_SPA_SHELL"));
    }

    const assetRes = await fetch(`${baseUrl}/assets/app.js`);
    assert.equal(assetRes.status, 200);
    assert.ok((await assetRes.text()).includes("__AECE_ASSET__"));

    const missingAssetRes = await fetch(`${baseUrl}/assets/missing.js`);
    assert.equal(missingAssetRes.status, 404);
    assert.equal((missingAssetRes.headers.get("content-type") ?? "").includes("application/json"), true);

    for (const apiNotFound of ["/api/v1/does-not-exist", "/api/does-not-exist", "/ws"]) {
      const res = await fetch(`${baseUrl}${apiNotFound}`);
      assert.equal(res.status, 404, `Expected 404 for ${apiNotFound}`);
      const json = (await res.json()) as { ok: boolean; error: { code: string } };
      assert.equal(json.ok, false);
      assert.equal(json.error.code, "NOT_FOUND");
    }

    const readyRes = await fetch(`${baseUrl}/api/v1/health/ready`);
    assert.equal(readyRes.status, 200);
    const readyJson = (await readyRes.json()) as {
      data: { aiProvider: { provider: string; mode: string }; database: { dialect: string; dbPath: string } };
    };
    assert.equal(readyJson.data.aiProvider.provider, "disabled");
    assert.equal(readyJson.data.aiProvider.mode, "rule-based-fallback");
    assert.equal(readyJson.data.database.dialect, "postgresql");

    const setupRes = await fetch(`${baseUrl}/api/v1/auth/setup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://aece-project.onrender.com",
      },
      body: JSON.stringify({
        email: "render-owner@aece.local",
        displayName: "Render Owner",
        password: "StrongPassword123",
        workspaceName: "Render Governance",
      }),
    });
    assert.equal(setupRes.status, 201);
    const { rawHeader, pair: ownerCookie } = extractCookiePair(setupRes);
    assert.match(rawHeader, /HttpOnly/i);
    assert.match(rawHeader, /SameSite=Lax/i);
    assert.match(rawHeader, /Secure/i);

    const unauthCloseCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      ws.on("close", (code) => resolve(code));
      ws.on("error", () => resolve(1006));
    });
    assert.equal(unauthCloseCode, 1008);

    const authWsMsg = await new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
        headers: { Cookie: ownerCookie },
      });
      ws.on("message", (data) => {
        ws.close();
        resolve(data.toString());
      });
      ws.on("error", reject);
    });
    assert.ok(authWsMsg.includes("AECE WebSocket connected"));

    const anlRes = await fetch(`${baseUrl}/api/v1/analyses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://aece-project.onrender.com",
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        mode: "ai",
        title: "Render single-service deterministic policy test",
        description:
          "Evaluate automated loan screening policy with mandatory human review and appeals.",
        context: "Consumer lending",
        decisionOwner: "Risk Officer",
        stakeholders: ["applicants", "underwriters"],
        benefits: "Consistent intake documentation",
        potentialHarms: "Potential disparate impact without periodic fairness audit",
        evidence: ["Internal policy checklist v1"],
        alternatives: ["Manual intake screening"],
        safeguards: "Human underwriter review required before final rejection",
      }),
    });
    assert.equal(anlRes.status, 201);
    const anlJson = (await anlRes.json()) as {
      data: {
        evaluationMethod: string;
        requiresHumanReview: boolean;
        optionalLocalAiNote: string | null;
        frameworks: unknown[];
      };
    };
    assert.equal(anlJson.data.evaluationMethod, "rule-based");
    assert.equal(anlJson.data.requiresHumanReview, true);
    assert.equal(anlJson.data.optionalLocalAiNote, null);
    assert.equal(anlJson.data.frameworks.length, 5);
  } finally {
    await closeWebSocket();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await conn.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
