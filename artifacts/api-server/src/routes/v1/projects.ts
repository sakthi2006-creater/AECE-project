import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1000).optional(),
  domain: z.string().trim().max(64).optional(),
});

export function createV1ProjectsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.use(requireAuth);

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const projects = await workspacesRepo.listProjects(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { projects });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createProjectSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createProjectSchema>;
        const project = await workspacesRepo.createProject({
          workspaceId: req.resolvedWorkspaceId!,
          name: body.name,
          description: body.description ?? null,
          domain: body.domain,
          userId: req.auth!.user.id,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "PROJECT_CREATED",
          resourceType: "project",
          resourceId: String(project.id),
          actionSummary: `Created project "${project.name}"`,
        });
        sendSuccess(req, res, project, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
