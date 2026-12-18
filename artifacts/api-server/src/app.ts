import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import {
  db as defaultDb,
  sqliteConnection as defaultSqlite,
  activeDbPath as defaultDbPath,
  type DatabaseConnection,
} from "@workspace/db";
import { loadConfig, type AppConfig } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { requestContext } from "./middlewares/requestContext.js";
import { createCorsMiddleware, securityHeaders } from "./middlewares/security.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { AIProviderRegistry } from "./providers/ai/registry.js";
import type { FetchLike } from "./providers/ai/ollama.provider.js";
import { DecisionsRepository } from "./repositories/decisions.repository.js";
import { WeightsRepository } from "./repositories/weights.repository.js";
import { AuthRepository } from "./repositories/auth.repository.js";
import { WorkspacesRepository } from "./repositories/workspaces.repository.js";
import { WorkspaceOwnershipVerifier } from "./repositories/workspace-ownership.js";
import { RegistryRepository } from "./repositories/registry.repository.js";
import { CognitionRepository } from "./repositories/cognition.repository.js";
import { AuditRepository } from "./repositories/audit.repository.js";
import { RisksRepository } from "./repositories/risks.repository.js";
import { FairnessRepository } from "./repositories/fairness.repository.js";
import { SimulationsRepository } from "./repositories/simulations.repository.js";
import { ExperimentsRepository } from "./repositories/experiments.repository.js";
import { HealthService } from "./services/health.service.js";
import { DecisionsService } from "./services/decisions.service.js";
import { WeightsService } from "./services/weights.service.js";
import { GovernanceService } from "./services/governance.service.js";
import { ScenariosService } from "./services/scenarios.service.js";
import { AuthService } from "./services/auth.service.js";
import { CognitionService } from "./services/cognition.service.js";
import { createApiRouter } from "./routes/index.js";

export interface CreateAppOptions {
  config?: AppConfig;
  database?: Pick<DatabaseConnection, "db" | "sqlite" | "dbPath">;
  aiFetch?: FetchLike;
  enableHttpLogging?: boolean;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const config = options.config ?? loadConfig();
  const database = options.database ?? {
    db: defaultDb,
    sqlite: defaultSqlite,
    dbPath: defaultDbPath,
  };

  const aiRegistry = new AIProviderRegistry(config.ai, options.aiFetch);
  const decisionsRepo = new DecisionsRepository(database.db);
  const weightsRepo = new WeightsRepository(database.db);
  const authRepo = new AuthRepository(database.db);
  const workspacesRepo = new WorkspacesRepository(database.db);
  const ownership = new WorkspaceOwnershipVerifier(database.db);
  const registryRepo = new RegistryRepository(database.db);
  const cognitionRepo = new CognitionRepository(database.db);
  const auditRepo = new AuditRepository(database.db);
  const risksRepo = new RisksRepository(database.db);
  const fairnessRepo = new FairnessRepository(database.db);
  const simulationsRepo = new SimulationsRepository(database.db);
  const experimentsRepo = new ExperimentsRepository(database.db);

  const healthService = new HealthService(database, aiRegistry);
  const decisionsService = new DecisionsService(decisionsRepo);
  const weightsService = new WeightsService(weightsRepo);
  const governanceService = new GovernanceService(decisionsRepo);
  const scenariosService = new ScenariosService();
  const authService = new AuthService(authRepo, workspacesRepo, auditRepo);
  const cognitionService = new CognitionService(
    cognitionRepo,
    weightsRepo,
    aiRegistry,
    auditRepo,
  );

  const app: Express = express();
  app.disable("x-powered-by");
  app.set("aeceAuthService", authService);

  app.use(requestContext);
  app.use(securityHeaders);

  if (options.enableHttpLogging !== false && config.nodeEnv !== "test") {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => (req as express.Request).requestId,
        serializers: {
          req(req) {
            return {
              id: req.id,
              method: req.method,
              url: req.url?.split("?")[0],
            };
          },
          res(res) {
            return {
              statusCode: res.statusCode,
            };
          },
        },
      }),
    );
  }

  app.use(createCorsMiddleware(config.corsOrigins));
  app.use(cookieParser());
  app.use(express.json({ limit: config.requestBodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: config.requestBodyLimit }));

  app.use(
    "/api",
    createApiRouter({
      config,
      authService,
      authRepo,
      workspacesRepo,
      ownership,
      registryRepo,
      auditRepo,
      risksRepo,
      fairnessRepo,
      simulationsRepo,
      experimentsRepo,
      cognitionService,
      decisionsRepo,
      weightsRepo,
      healthService,
      decisionsService,
      weightsService,
      governanceService,
      scenariosService,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
