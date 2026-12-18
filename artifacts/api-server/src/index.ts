import http from "node:http";
import {
  createDatabaseConnection,
  runAdditiveMigrations,
} from "@workspace/db";
import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";
import { closeWebSocket, setupWebSocket } from "./lib/websocket.js";

async function bootstrap(): Promise<void> {
  const config = loadConfig();

  const dbConn = await createDatabaseConnection({
    nodeEnv: config.nodeEnv,
    databaseUrl: config.database.databaseUrl,
    pgliteDataDir: config.database.pgliteDataDir,
    pgPoolMax: config.database.pgPoolMax,
    onPoolError: (err) => {
      logger.warn({ err: err.message }, "PostgreSQL pool idle client warning");
    },
  });

  try {
    const migrationResult = await runAdditiveMigrations(dbConn);
    logger.info(
      {
        driver: dbConn.driver,
        target: dbConn.targetLabel,
        applied: migrationResult.applied,
        skipped: migrationResult.skipped,
      },
      "PostgreSQL additive migrations verified",
    );
  } catch (err) {
    logger.error({ err }, "PostgreSQL migration failed during startup");
    await dbConn.close().catch(() => undefined);
    process.exit(1);
  }

  const app = createApp({
    config,
    database: dbConn,
  });

  if (config.isProduction && !app.get("aeceFrontendServed")) {
    logger.error(
      "Built frontend bundle (artifacts/aece/dist/public/index.html) was not found. Run `pnpm run build` before starting in production.",
    );
    await dbConn.close().catch(() => undefined);
    process.exit(1);
  }

  const server = http.createServer(app);
  setupWebSocket(server, app.get("aeceAuthService"));

  server.listen(config.port, "0.0.0.0", () => {
    logger.info(
      {
        host: "0.0.0.0",
        port: config.port,
        nodeEnv: config.nodeEnv,
        dbDriver: dbConn.driver,
        dbTarget: dbConn.targetLabel,
        aiProvider: config.ai.provider,
        frontendServed: Boolean(app.get("aeceFrontendServed")),
      },
      "AECE 2.0 Server listening with PostgreSQL, frontend static hosting, /api/v1, and WebSocket support",
    );
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Shutting down AECE Server");

    await closeWebSocket();
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await dbConn.close();

    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  logger.error({ err }, "Fatal AECE Server startup failure");
  process.exit(1);
});
