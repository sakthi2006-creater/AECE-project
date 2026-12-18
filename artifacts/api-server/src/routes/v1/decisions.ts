import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import type { DecisionsService } from "../../services/decisions.service.js";

const listDecisionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  decision: z.enum(["APPROVED", "CONDITIONAL", "FLAGGED", "BLOCKED"]).optional(),
});

const decisionIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const feedbackBodySchema = z.object({
  userFeedback: z.enum(["approve", "reject"]),
  comment: z.string().trim().min(1).max(2000).optional(),
});

export function createV1DecisionsRouter(
  decisionsService: DecisionsService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get(
    "/",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ query: listDecisionsQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof listDecisionsQuerySchema>;
        const result = await decisionsService.listDecisions({
          ...query,
          workspaceId: req.resolvedWorkspaceId!,
        });
        sendSuccess(req, res, result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: decisionIdParamsSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof decisionIdParamsSchema>;
        const [decision, feedback] = await Promise.all([
          decisionsService.getDecisionById(id, req.resolvedWorkspaceId!),
          decisionsService.listFeedback(id, req.resolvedWorkspaceId!),
        ]);
        sendSuccess(req, res, { ...decision, feedback });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:id/feedback",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: decisionIdParamsSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof decisionIdParamsSchema>;
        const feedback = await decisionsService.listFeedback(id, req.resolvedWorkspaceId!);
        sendSuccess(req, res, { feedback });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/:id/feedback",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "reviewer", "analyst"]),
    validateRequest({ params: decisionIdParamsSchema, body: feedbackBodySchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof decisionIdParamsSchema>;
        const body = req.body as z.infer<typeof feedbackBodySchema>;
        const saved = await decisionsService.submitFeedback({
          decisionId: id,
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          userFeedback: body.userFeedback,
          comment: body.comment ?? null,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "DECISION_REVIEWED",
          resourceType: "decision",
          resourceId: String(id),
          actionSummary: `Logged governance review (${body.userFeedback}) on Decision #${id}`,
          metadata: {
            userFeedback: body.userFeedback,
            comment: body.comment ?? null,
            actorRole: req.workspaceRole,
          },
        });

        sendSuccess(req, res, saved, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
