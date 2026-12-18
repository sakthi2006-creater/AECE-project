import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { AppError, sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../../repositories/workspace-ownership.js";
import type { WeightsRepository } from "../../repositories/weights.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import type { SimulationsRepository } from "../../repositories/simulations.repository.js";
import { executeSimulationDeterministic } from "../../services/simulation-engine.js";

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const variationSchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().min(2).max(160),
  descriptionAppend: z.string().trim().max(2000).optional(),
  benefitsOverride: z.string().trim().max(2000).optional(),
  harmsOverride: z.string().trim().max(2000).optional(),
  safeguardsOverride: z.string().trim().max(2000).optional(),
  evidenceAdded: z.array(z.string().trim().min(1).max(400)).max(20).optional(),
  stakeholdersAdded: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
});

const createSimulationSchema = z.object({
  aiSystemId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(3).max(200),
  description: z.string().trim().min(15).max(8000),
  decisionContext: z.string().trim().min(2).max(1000),
  mode: z.enum(["human", "ai"]).default("ai"),
  decisionOwner: z.string().trim().max(160).optional(),
  benefits: z.string().trim().max(2000).optional(),
  potentialHarms: z.string().trim().max(2000).optional(),
  safeguards: z.string().trim().max(2000).optional(),
  stakeholders: z.array(z.string().trim().min(1).max(200)).min(1).max(30),
  evidence: z.array(z.string().trim().min(1).max(400)).max(30).default([]),
  selectedFrameworks: z
    .array(z.enum(["utilitarian", "deontological", "virtue", "care", "context"]))
    .min(1)
    .max(5)
    .default(["utilitarian", "deontological", "virtue", "care", "context"]),
  assumptions: z.array(z.string().trim().min(1).max(400)).max(20).default([]),
  perspectives: z
    .array(
      z.enum([
        "decision-maker",
        "affected-advocate",
        "vulnerable-advocate",
        "rights-reviewer",
        "risk-assessor",
        "governance-auditor",
      ]),
    )
    .min(1)
    .max(6)
    .default(["decision-maker", "rights-reviewer", "risk-assessor", "governance-auditor"]),
  variations: z.array(variationSchema).max(10).default([]),
});

export function createV1SimulationsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  simulationsRepo: SimulationsRepository,
  weightsRepo: WeightsRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const scenarios = await simulationsRepo.listScenarios(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { simulations: scenarios });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createSimulationSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createSimulationSchema>;
        await ownership.assertAiSystemInWorkspace(body.aiSystemId, req.resolvedWorkspaceId!);
        const scenario = await simulationsRepo.createScenario({
          workspaceId: req.resolvedWorkspaceId!,
          userId: req.auth!.user.id,
          aiSystemId: body.aiSystemId,
          config: body,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "SIMULATION_SCENARIO_CREATED",
          resourceType: "simulation_scenario",
          resourceId: String(scenario.id),
          actionSummary: `Created simulation scenario "${scenario.name}" (${scenario.variations.length} variation(s))`,
          metadata: {
            frameworks: scenario.selectedFrameworks,
            perspectives: scenario.perspectives,
          },
        });

        sendSuccess(req, res, scenario, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof idParamSchema>;
        const scenario = await simulationsRepo.getScenarioById(id, req.resolvedWorkspaceId!);
        if (!scenario) {
          throw new AppError(404, "SIMULATION_NOT_FOUND", `Simulation #${id} not found.`);
        }
        sendSuccess(req, res, scenario);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/:id/execute",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof idParamSchema>;
        const scenario = await simulationsRepo.getScenarioById(id, req.resolvedWorkspaceId!);
        if (!scenario) {
          throw new AppError(404, "SIMULATION_NOT_FOUND", `Simulation #${id} not found.`);
        }

        const weights = await weightsRepo.getLatest(req.resolvedWorkspaceId!);
        const configSnapshot = {
          name: scenario.name,
          description: scenario.description,
          decisionContext: scenario.decisionContext,
          mode: scenario.executionConfig.mode,
          decisionOwner: scenario.executionConfig.decisionOwner,
          benefits: scenario.executionConfig.benefits,
          potentialHarms: scenario.executionConfig.potentialHarms,
          safeguards: scenario.executionConfig.safeguards,
          stakeholders: scenario.stakeholders,
          evidence: scenario.evidence,
          selectedFrameworks: scenario.selectedFrameworks,
          assumptions: scenario.assumptions,
          perspectives: scenario.perspectives,
          variations: scenario.variations,
        };

        const execution = executeSimulationDeterministic(configSnapshot, weights);
        const run = await simulationsRepo.saveExecutionRun({
          workspaceId: req.resolvedWorkspaceId!,
          scenarioId: scenario.id,
          userId: req.auth!.user.id,
          inputSnapshot: { config: configSnapshot, weights },
          execution,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "SIMULATION_EXECUTED",
          resourceType: "simulation_run",
          resourceId: String(run.id),
          actionSummary: `Executed deterministic simulation "${scenario.name}" (${execution.variants.length} variant(s))`,
          metadata: {
            scenarioId: scenario.id,
            engineVersion: execution.engineVersion,
            baselineVerdict: execution.variants[0]?.verdict,
          },
        });

        const runs = await simulationsRepo.getScenarioResults(scenario.id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { runId: run.id, execution, runs }, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id/results",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof idParamSchema>;
        const scenario = await simulationsRepo.getScenarioById(id, req.resolvedWorkspaceId!);
        if (!scenario) {
          throw new AppError(404, "SIMULATION_NOT_FOUND", `Simulation #${id} not found.`);
        }
        const runs = await simulationsRepo.getScenarioResults(id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { scenario, runs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
