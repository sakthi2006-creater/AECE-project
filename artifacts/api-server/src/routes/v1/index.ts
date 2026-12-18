import { Router, type IRouter } from "express";
import type { AppConfig } from "../../config/env.js";
import type { AuthRepository } from "../../repositories/auth.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import type { RegistryRepository } from "../../repositories/registry.repository.js";
import type { RisksRepository } from "../../repositories/risks.repository.js";
import type { FairnessRepository } from "../../repositories/fairness.repository.js";
import type { SimulationsRepository } from "../../repositories/simulations.repository.js";
import type { ExperimentsRepository } from "../../repositories/experiments.repository.js";
import type { WeightsRepository } from "../../repositories/weights.repository.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../../repositories/workspace-ownership.js";
import type { AuthService } from "../../services/auth.service.js";
import type { CognitionService } from "../../services/cognition.service.js";
import type { DecisionsService } from "../../services/decisions.service.js";
import type { GovernanceService } from "../../services/governance.service.js";
import type { HealthService } from "../../services/health.service.js";
import type { ScenariosService } from "../../services/scenarios.service.js";
import type { WeightsService } from "../../services/weights.service.js";
import { createV1HealthRouter } from "./health.js";
import { createV1DecisionsRouter } from "./decisions.js";
import { createV1WeightsRouter } from "./weights.js";
import { createV1GovernanceRouter } from "./governance.js";
import { createV1ScenariosRouter } from "./scenarios.js";
import { createV1SystemRouter } from "./system.js";
import { createV1AuthRouter } from "./auth.js";
import { createV1WorkspacesRouter } from "./workspaces.js";
import { createV1ProjectsRouter } from "./projects.js";
import {
  createV1AiSystemsRouter,
  createV1DatasetsRouter,
  createV1ModelsRouter,
} from "./registry.js";
import { createV1AnalysesRouter } from "./analyses.js";
import { createV1AuditRouter } from "./audit.js";
import { createV1RisksRouter } from "./risks.js";
import { createV1FairnessRouter } from "./fairness.js";
import { createV1SimulationsRouter } from "./simulations.js";
import { createV1ExperimentsRouter } from "./experiments.js";
import { createV1ReportsRouter } from "./reports.js";

export interface V1RouterDependencies {
  config: AppConfig;
  authService: AuthService;
  authRepo: AuthRepository;
  workspacesRepo: WorkspacesRepository;
  ownership: WorkspaceOwnershipVerifier;
  registryRepo: RegistryRepository;
  auditRepo: AuditRepository;
  risksRepo: RisksRepository;
  fairnessRepo: FairnessRepository;
  simulationsRepo: SimulationsRepository;
  experimentsRepo: ExperimentsRepository;
  weightsRepo: WeightsRepository;
  cognitionService: CognitionService;
  healthService: HealthService;
  decisionsService: DecisionsService;
  weightsService: WeightsService;
  governanceService: GovernanceService;
  scenariosService: ScenariosService;
}

export function createV1Router(deps: V1RouterDependencies): IRouter {
  const router: IRouter = Router();

  router.use("/health", createV1HealthRouter(deps.healthService));
  router.use("/system", createV1SystemRouter(deps.decisionsService, deps.healthService, deps.authService));
  router.use("/auth", createV1AuthRouter(deps.authService, deps.config));
  router.use(
    "/workspaces",
    createV1WorkspacesRouter(deps.authService, deps.authRepo, deps.workspacesRepo, deps.auditRepo),
  );
  router.use(
    "/projects",
    createV1ProjectsRouter(deps.authService, deps.workspacesRepo, deps.auditRepo),
  );
  router.use(
    "/ai-systems",
    createV1AiSystemsRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.registryRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/models",
    createV1ModelsRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.registryRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/datasets",
    createV1DatasetsRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.registryRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/analyses",
    createV1AnalysesRouter(deps.authService, deps.workspacesRepo, deps.cognitionService, deps.ownership),
  );
  router.use(
    "/audit",
    createV1AuditRouter(deps.authService, deps.workspacesRepo, deps.auditRepo),
  );
  router.use(
    "/risks",
    createV1RisksRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.risksRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/fairness",
    createV1FairnessRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.fairnessRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/simulations",
    createV1SimulationsRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.simulationsRepo,
      deps.weightsRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/experiments",
    createV1ExperimentsRouter(
      deps.authService,
      deps.workspacesRepo,
      deps.experimentsRepo,
      deps.weightsRepo,
      deps.auditRepo,
      deps.ownership,
    ),
  );
  router.use(
    "/reports",
    createV1ReportsRouter({
      authService: deps.authService,
      workspacesRepo: deps.workspacesRepo,
      decisionsService: deps.decisionsService,
      cognitionService: deps.cognitionService,
      fairnessRepo: deps.fairnessRepo,
      risksRepo: deps.risksRepo,
      simulationsRepo: deps.simulationsRepo,
      experimentsRepo: deps.experimentsRepo,
      auditRepo: deps.auditRepo,
    }),
  );

  router.use(
    "/decisions",
    createV1DecisionsRouter(deps.decisionsService, deps.authService, deps.workspacesRepo, deps.auditRepo),
  );
  router.use(
    "/weights",
    createV1WeightsRouter(deps.weightsService, deps.authService, deps.workspacesRepo, deps.auditRepo),
  );
  router.use(
    "/governance",
    createV1GovernanceRouter(
      deps.governanceService,
      deps.decisionsService,
      deps.authService,
      deps.workspacesRepo,
      deps.auditRepo,
    ),
  );
  router.use(
    "/scenarios",
    createV1ScenariosRouter(deps.scenariosService, deps.authService, deps.workspacesRepo),
  );

  return router;
}
