import { Router, type IRouter } from "express";
import { WORKSPACE_ROLES } from "@workspace/db";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { DecisionsService } from "../../services/decisions.service.js";
import type { CognitionService } from "../../services/cognition.service.js";
import type { FairnessRepository } from "../../repositories/fairness.repository.js";
import type { RisksRepository } from "../../repositories/risks.repository.js";
import type { SimulationsRepository } from "../../repositories/simulations.repository.js";
import type { ExperimentsRepository } from "../../repositories/experiments.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

export interface ReportsRouterDeps {
  authService: AuthService;
  workspacesRepo: WorkspacesRepository;
  decisionsService: DecisionsService;
  cognitionService: CognitionService;
  fairnessRepo: FairnessRepository;
  risksRepo: RisksRepository;
  simulationsRepo: SimulationsRepository;
  experimentsRepo: ExperimentsRepository;
  auditRepo: AuditRepository;
}

export function createV1ReportsRouter(deps: ReportsRouterDeps): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(deps.authService));

  router.get(
    "/bundle",
    createWorkspaceGuard(deps.workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const workspaceId = req.resolvedWorkspaceId!;
        const [
          decisionsPage,
          analyses,
          fairnessEvaluations,
          risks,
          simulations,
          experiments,
          auditEvents,
          auditIntegrity,
        ] = await Promise.all([
          deps.decisionsService.listDecisions({ limit: 200, offset: 0, workspaceId }),
          deps.cognitionService.listAnalyses(workspaceId, 100, 0),
          deps.fairnessRepo.listByWorkspace(workspaceId),
          deps.risksRepo.listByWorkspace(workspaceId),
          deps.simulationsRepo.listScenarios(workspaceId),
          deps.experimentsRepo.listByWorkspace(workspaceId),
          deps.auditRepo.listByWorkspace(workspaceId, { limit: 100 }),
          deps.auditRepo.verifyIntegrity(workspaceId),
        ]);

        sendSuccess(req, res, {
          generatedAt: new Date().toISOString(),
          workspaceId,
          summary: {
            decisionsCount: decisionsPage.total,
            analysesCount: analyses.length,
            fairnessCount: fairnessEvaluations.length,
            risksCount: risks.length,
            simulationsCount: simulations.length,
            experimentsCount: experiments.length,
            auditEventsCount: auditEvents.length,
            auditChainValid: auditIntegrity.valid,
          },
          decisions: decisionsPage.decisions,
          analyses,
          fairnessEvaluations,
          risks,
          simulations,
          experiments,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
