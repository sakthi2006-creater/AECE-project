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
import type { ExperimentsRepository } from "../../repositories/experiments.repository.js";
import { executeResearchExperimentDeterministic } from "../../services/research-engine.js";

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const baselineScenarioSchema = z.object({
  mode: z.enum(["human", "ai"]).default("ai"),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(15).max(8000),
  context: z.string().trim().max(2000).optional(),
  decisionOwner: z.string().trim().max(160).optional(),
  stakeholders: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  benefits: z.string().trim().max(2000).optional(),
  potentialHarms: z.string().trim().max(2000).optional(),
  evidence: z.array(z.string().trim().min(1).max(400)).max(30).default([]),
  alternatives: z.array(z.string().trim().min(1).max(400)).max(20).default([]),
  safeguards: z.string().trim().max(2000).optional(),
});

const variationSchema = z.object({
  key: z.string().trim().min(1).max(64),
  kind: z.enum(["weight_sensitivity", "evidence_sensitivity", "scenario_variation"]),
  label: z.string().trim().min(2).max(160),
  weightOverrides: z
    .object({
      utilitarian: z.number().min(0).max(1).optional(),
      deontological: z.number().min(0).max(1).optional(),
      virtue: z.number().min(0).max(1).optional(),
      care: z.number().min(0).max(1).optional(),
      context: z.number().min(0).max(1).optional(),
    })
    .optional(),
  evidenceOverride: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
  safeguardsOverride: z.string().trim().max(2000).optional(),
  potentialHarmsOverride: z.string().trim().max(2000).optional(),
  descriptionAppend: z.string().trim().max(2000).optional(),
});

const createExperimentSchema = z.object({
  projectId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(3).max(200),
  researchQuestion: z.string().trim().min(5).max(1000),
  hypothesis: z.string().trim().min(5).max(2000),
  baselineScenario: baselineScenarioSchema,
  selectedFrameworks: z
    .array(z.enum(["utilitarian", "deontological", "virtue", "care", "context"]))
    .min(1)
    .max(5)
    .default(["utilitarian", "deontological", "virtue", "care", "context"]),
  controlledVariables: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  variations: z.array(variationSchema).max(12).default([]),
  includeDefaultWeightSensitivity: z.boolean().default(true),
  expectedObservations: z.string().trim().max(2000).optional(),
  methodologyNotes: z.string().trim().min(5).max(4000),
});

const updateExperimentSchema = z.object({
  name: z.string().trim().min(3).max(200).optional(),
  researchQuestion: z.string().trim().min(5).max(1000).optional(),
  hypothesis: z.string().trim().min(5).max(2000).optional(),
  expectedObservations: z.string().trim().max(2000).nullable().optional(),
  methodologyNotes: z.string().trim().min(5).max(4000).optional(),
  variations: z.array(variationSchema).max(12).optional(),
});

export function createV1ExperimentsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  experimentsRepo: ExperimentsRepository,
  weightsRepo: WeightsRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const experiments = await experimentsRepo.listByWorkspace(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { experiments });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createExperimentSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createExperimentSchema>;
        await ownership.assertProjectInWorkspace(body.projectId, req.resolvedWorkspaceId!);
        const experiment = await experimentsRepo.create({
          workspaceId: req.resolvedWorkspaceId!,
          projectId: body.projectId,
          userId: req.auth!.user.id,
          expectedObservations: body.expectedObservations ?? null,
          config: {
            name: body.name,
            researchQuestion: body.researchQuestion,
            hypothesis: body.hypothesis,
            baselineScenario: body.baselineScenario,
            selectedFrameworks: body.selectedFrameworks,
            controlledVariables: body.controlledVariables,
            variations: body.variations,
            includeDefaultWeightSensitivity: body.includeDefaultWeightSensitivity,
            methodologyNotes: body.methodologyNotes,
          },
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "EXPERIMENT_CREATED",
          resourceType: "research_experiment",
          resourceId: String(experiment.id),
          actionSummary: `Created research experiment "${experiment.name}"`,
          metadata: {
            projectId: experiment.projectId,
            variationCount: experiment.variations.length,
          },
        });

        sendSuccess(req, res, experiment, 201);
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
        const experiment = await experimentsRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!experiment) {
          throw new AppError(404, "EXPERIMENT_NOT_FOUND", `Experiment #${id} not found.`);
        }
        sendSuccess(req, res, experiment);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ params: idParamSchema, body: updateExperimentSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updateExperimentSchema>;
        const updated = await experimentsRepo.updateInWorkspace({
          id,
          workspaceId: req.resolvedWorkspaceId!,
          ...body,
        });
        if (!updated) {
          throw new AppError(404, "EXPERIMENT_NOT_FOUND", `Experiment #${id} not found.`);
        }

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "EXPERIMENT_UPDATED",
          resourceType: "research_experiment",
          resourceId: String(updated.id),
          actionSummary: `Updated research experiment "${updated.name}"`,
        });

        sendSuccess(req, res, updated);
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
        const experiment = await experimentsRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!experiment) {
          throw new AppError(404, "EXPERIMENT_NOT_FOUND", `Experiment #${id} not found.`);
        }

        const weights = await weightsRepo.getLatest(req.resolvedWorkspaceId!);
        const config = {
          name: experiment.name,
          researchQuestion: experiment.researchQuestion,
          hypothesis: experiment.hypothesis,
          baselineScenario: experiment.baselineScenario,
          selectedFrameworks: experiment.selectedFrameworks,
          controlledVariables: experiment.controlledVariables,
          variations: experiment.variations,
          includeDefaultWeightSensitivity:
            experiment.evaluationConfig.includeDefaultWeightSensitivity ?? true,
          methodologyNotes: experiment.methodologyNotes,
        };

        const execution = executeResearchExperimentDeterministic(config, weights);
        const run = await experimentsRepo.saveExecutionRun({
          workspaceId: req.resolvedWorkspaceId!,
          experimentId: experiment.id,
          userId: req.auth!.user.id,
          inputSnapshot: { config, weights },
          execution,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "EXPERIMENT_EXECUTED",
          resourceType: "experiment_run",
          resourceId: String(run.id),
          actionSummary: `Executed experiment "${experiment.name}" (${execution.cases.length} case(s))`,
          metadata: {
            experimentId: experiment.id,
            engineVersion: execution.engineVersion,
            methodologyVersion: execution.methodologyVersion,
            repeatabilityHash: execution.repeatabilityHash,
          },
        });

        const runs = await experimentsRepo.getRunResults(experiment.id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { runId: run.id, execution, runs }, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id/runs",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof idParamSchema>;
        const experiment = await experimentsRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!experiment) {
          throw new AppError(404, "EXPERIMENT_NOT_FOUND", `Experiment #${id} not found.`);
        }
        const runs = await experimentsRepo.listRuns(id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { runs });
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
        const experiment = await experimentsRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!experiment) {
          throw new AppError(404, "EXPERIMENT_NOT_FOUND", `Experiment #${id} not found.`);
        }
        const runs = await experimentsRepo.getRunResults(id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { experiment, runs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
