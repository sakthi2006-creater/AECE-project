import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../middlewares/validate.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../middlewares/auth.js";
import type { AuthService } from "../services/auth.service.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";
import type { DecisionsService } from "../services/decisions.service.js";

const legacyHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  decision: z.enum(["APPROVED", "CONDITIONAL", "FLAGGED", "BLOCKED"]).optional(),
});

const legacyFeedbackBodySchema = z.object({
  decisionId: z.coerce.number().int().positive(),
  userFeedback: z.enum(["approve", "reject"]),
  comment: z.string().trim().max(2000).optional(),
});

export function createLegacyHistoryRouter(
  decisionsService: DecisionsService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.get(
    "/history",
    requireAuth,
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ query: legacyHistoryQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof legacyHistoryQuerySchema>;
        const result = await decisionsService.listDecisions({
          ...query,
          workspaceId: req.resolvedWorkspaceId!,
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/feedback",
    requireAuth,
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "reviewer", "analyst"]),
    validateRequest({ body: legacyFeedbackBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof legacyFeedbackBodySchema>;
        const saved = await decisionsService.submitFeedback({
          ...body,
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "DECISION_REVIEWED",
          resourceType: "decision",
          resourceId: String(body.decisionId),
          actionSummary: `Logged review (${body.userFeedback}) on Decision #${body.decisionId}`,
        });
        res.json(saved);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
