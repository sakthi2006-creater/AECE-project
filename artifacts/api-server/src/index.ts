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

const server = http.createServer(app);
setupWebSocket(server, app.get("aeceAuthService"));

server.listen(config.port, () => {
  logger.info(
    {
      port: config.port,
      nodeEnv: config.nodeEnv,
      aiProvider: config.ai.provider,
    },
    "AECE 2.0 API Server listening with /api/v1 and WebSocket support",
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
