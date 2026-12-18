import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../../repositories/workspace-ownership.js";
import type { CognitionService } from "../../services/cognition.service.js";

const listAnalysesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

const analysisIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const createAnalysisBodySchema = z.object({
  mode: z.enum(["human", "ai"]).default("human"),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(10000),
  context: z.string().trim().max(4000).optional(),
  decisionOwner: z.string().trim().max(160).optional(),
  decisionType: z.string().trim().max(120).optional(),
  stakeholders: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  intendedOutcomes: z.string().trim().max(2000).optional(),
  benefits: z.string().trim().max(2000).optional(),
  potentialHarms: z.string().trim().max(2000).optional(),
  evidence: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  alternatives: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  safeguards: z.string().trim().max(2000).optional(),
  additionalContext: z.string().trim().max(2000).optional(),
  selectedFrameworks: z
    .array(z.enum(["utilitarian", "deontological", "virtue", "care", "context"]))
    .min(1)
    .max(5)
    .optional(),
  projectId: z.coerce.number().int().positive().optional(),
  aiSystemId: z.coerce.number().int().positive().optional(),
});

const reviewAnalysisBodySchema = z.object({
  stance: z.enum(["approve", "reject", "conditional"]),
  verdict: z.enum(["APPROVED", "CONDITIONAL", "FLAGGED", "BLOCKED"]).optional(),
  reason: z.string().trim().min(3).max(2000),
});

export function createV1AnalysesRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  cognitionService: CognitionService,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get(
    "/",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ query: listAnalysesQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof listAnalysesQuerySchema>;
        const analyses = await cognitionService.listAnalyses(
          req.resolvedWorkspaceId!,
          query.limit,
          query.offset,
        );
        sendSuccess(req, res, { analyses });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: analysisIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof analysisIdParamSchema>;
        const analysis = await cognitionService.getAnalysis(id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, analysis);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createAnalysisBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createAnalysisBodySchema>;
        await ownership.assertProjectInWorkspace(body.projectId, req.resolvedWorkspaceId!);
        await ownership.assertAiSystemInWorkspace(body.aiSystemId, req.resolvedWorkspaceId!);
        const result = await cognitionService.runAnalysis({
          workspaceId: req.resolvedWorkspaceId!,
          userId: req.auth!.user.id,
          projectId: body.projectId,
          aiSystemId: body.aiSystemId,
          input: body,
        });
        sendSuccess(req, res, result, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/:id/review",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "reviewer"]),
    validateRequest({ params: analysisIdParamSchema, body: reviewAnalysisBodySchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof analysisIdParamSchema>;
        const body = req.body as z.infer<typeof reviewAnalysisBodySchema>;
        const updated = await cognitionService.reviewAnalysis({
          analysisId: id,
          workspaceId: req.resolvedWorkspaceId!,
          reviewerUserId: req.auth!.user.id,
          reviewerName: req.auth!.user.displayName,
          actorRole: req.workspaceRole!,
          stance: body.stance,
          verdict: body.verdict,
          reason: body.reason,
        });
        sendSuccess(req, res, updated, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
