import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { validateRequest } from "../../middlewares/validate.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

const listAuditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).default(0),
  resourceType: z.string().trim().min(1).max(64).optional(),
});

export function createV1AuditRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get(
    "/",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ query: listAuditQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof listAuditQuerySchema>;
        const events = await auditRepo.listByWorkspace(req.resolvedWorkspaceId!, query);
        sendSuccess(req, res, { events });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/verify",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const report = await auditRepo.verifyIntegrity(req.resolvedWorkspaceId!);
        sendSuccess(req, res, report);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
