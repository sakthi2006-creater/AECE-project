import http from "node:http";
import {
  closeDefaultDatabase,
  createDatabaseConnection,
  runAdditiveMigrations,
  sqliteConnection,
} from "@workspace/db";
import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";
import { closeWebSocket, setupWebSocket } from "./lib/websocket.js";

const config = loadConfig();

const customDb = config.sqliteDbPath
  ? createDatabaseConnection(config.sqliteDbPath)
  : undefined;

const activeSqlite = customDb ? customDb.sqlite : sqliteConnection;
const migrationResult = runAdditiveMigrations(activeSqlite);
logger.info(
  { applied: migrationResult.applied, skipped: migrationResult.skipped },
  "SQLite additive migrations verified",
);

const app = createApp({
  config,
  database: customDb,
});

if (config.isProduction && !app.get("aeceFrontendServed")) {
  logger.error(
    "Built frontend bundle (artifacts/aece/dist/public/index.html) was not found. Run `pnpm run build` before starting in production.",
  );
  if (customDb) {
    customDb.close();
  } else {
    closeDefaultDatabase();
  }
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
      aiProvider: config.ai.provider,
      frontendServed: Boolean(app.get("aeceFrontendServed")),
    },
    "AECE 2.0 Server listening with frontend static hosting, /api/v1, and WebSocket support",
  );
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutting down AECE API Server");

  await closeWebSocket();
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });

  if (customDb) {
    customDb.close();
  } else {
    closeDefaultDatabase();
  }

  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
