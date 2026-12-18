import { Router, type IRouter } from "express";
import type { AppConfig } from "../config/env.js";
import type { AuthRepository } from "../repositories/auth.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";
import type { DecisionsRepository } from "../repositories/decisions.repository.js";
import type { RegistryRepository } from "../repositories/registry.repository.js";
import type { RisksRepository } from "../repositories/risks.repository.js";
import type { FairnessRepository } from "../repositories/fairness.repository.js";
import type { SimulationsRepository } from "../repositories/simulations.repository.js";
import type { ExperimentsRepository } from "../repositories/experiments.repository.js";
import type { WeightsRepository } from "../repositories/weights.repository.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../repositories/workspace-ownership.js";
import type { AuthService } from "../services/auth.service.js";
import type { CognitionService } from "../services/cognition.service.js";
import type { DecisionsService } from "../services/decisions.service.js";
import type { GovernanceService } from "../services/governance.service.js";
import type { HealthService } from "../services/health.service.js";
import type { ScenariosService } from "../services/scenarios.service.js";
import type { WeightsService } from "../services/weights.service.js";
import { createV1Router } from "./v1/index.js";
import { createLegacyHealthRouter } from "./health.js";
import { createLegacyEvaluateRouter } from "./evaluate.js";
import { createLegacyScenariosRouter } from "./scenarios.js";
import { createLegacyHistoryRouter } from "./history.js";
import { createLegacyWeightsRouter } from "./weights.js";
import { createLegacyGovernanceRouter } from "./governance.js";

export interface RootRouterDependencies {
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
  cognitionService: CognitionService;
  decisionsRepo: DecisionsRepository;
  weightsRepo: WeightsRepository;
  healthService: HealthService;
  decisionsService: DecisionsService;
  weightsService: WeightsService;
  governanceService: GovernanceService;
  scenariosService: ScenariosService;
}

export function createApiRouter(deps: RootRouterDependencies): IRouter {
  const router: IRouter = Router();

  router.use(
    "/v1",
    createV1Router({
      config: deps.config,
      authService: deps.authService,
      authRepo: deps.authRepo,
      workspacesRepo: deps.workspacesRepo,
      ownership: deps.ownership,
      registryRepo: deps.registryRepo,
      auditRepo: deps.auditRepo,
      risksRepo: deps.risksRepo,
      fairnessRepo: deps.fairnessRepo,
      simulationsRepo: deps.simulationsRepo,
      experimentsRepo: deps.experimentsRepo,
      cognitionService: deps.cognitionService,
      weightsRepo: deps.weightsRepo,
      healthService: deps.healthService,
      decisionsService: deps.decisionsService,
      weightsService: deps.weightsService,
      governanceService: deps.governanceService,
      scenariosService: deps.scenariosService,
    }),
  );

  router.use(createLegacyHealthRouter(deps.healthService));
  router.use(
    createLegacyEvaluateRouter(
      deps.decisionsRepo,
      deps.weightsRepo,
      deps.config,
      deps.authService,
      deps.workspacesRepo,
      deps.auditRepo,
    ),
  );
  router.use(createLegacyScenariosRouter(deps.scenariosService, deps.authService, deps.workspacesRepo));
  router.use(
    createLegacyHistoryRouter(
      deps.decisionsService,
      deps.authService,
      deps.workspacesRepo,
      deps.auditRepo,
    ),
  );
  router.use(
    createLegacyWeightsRouter(
      deps.weightsService,
      deps.authService,
      deps.workspacesRepo,
      deps.auditRepo,
    ),
  );
  router.use(
    createLegacyGovernanceRouter(
      deps.decisionsService,
      deps.governanceService,
      deps.healthService,
      deps.authService,
      deps.workspacesRepo,
      deps.auditRepo,
    ),
  );

  return router;
}
