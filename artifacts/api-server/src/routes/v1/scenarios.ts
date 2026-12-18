import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { ScenariosService } from "../../services/scenarios.service.js";

const generateScenarioBodySchema = z
  .object({
    category: z.string().trim().min(1).max(64).optional(),
  })
  .optional()
  .default({});

export function createV1ScenariosRouter(
  scenariosService: ScenariosService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.post(
    "/generate",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ body: generateScenarioBodySchema }),
    (req, res) => {
      const body = (req.body ?? {}) as z.infer<typeof generateScenarioBodySchema>;
      const generated = scenariosService.generateSampleScenario(body.category);
      sendSuccess(req, res, generated);
    },
  );

  return router;
}
