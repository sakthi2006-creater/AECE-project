import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import type { WeightsService } from "../../services/weights.service.js";

const weightsBodySchema = z.object({
  utilitarian: z.number().min(0).max(1),
  deontological: z.number().min(0).max(1),
  virtue: z.number().min(0).max(1),
  care: z.number().min(0).max(1),
  context: z.number().min(0).max(1),
});

export function createV1WeightsRouter(
  weightsService: WeightsService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const weights = await weightsService.getWeights(req.resolvedWorkspaceId!);
      sendSuccess(req, res, weights);
    } catch (err) {
      next(err);
    }
  });

  router.put(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    validateRequest({ body: weightsBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof weightsBodySchema>;
        const saved = await weightsService.updateWeights(body, {
          workspaceId: req.resolvedWorkspaceId!,
          updatedByUserId: req.auth!.user.id,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "WEIGHTS_UPDATED",
          resourceType: "weights",
          resourceId: String(req.resolvedWorkspaceId!),
          actionSummary: "Updated workspace normative framework policy weights",
          metadata: {
            weights: saved,
            actorRole: req.workspaceRole,
          },
        });

        sendSuccess(req, res, saved);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
