import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../middlewares/validate.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../middlewares/auth.js";
import type { AuthService } from "../services/auth.service.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { ScenariosService } from "../services/scenarios.service.js";

const legacyScenarioBodySchema = z
  .object({
    category: z.string().trim().min(1).max(64).optional(),
  })
  .optional()
  .default({});

export function createLegacyScenariosRouter(
  scenariosService: ScenariosService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.post(
    "/generate-scenario",
    requireAuth,
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ body: legacyScenarioBodySchema }),
    (req, res) => {
      const body = (req.body ?? {}) as z.infer<typeof legacyScenarioBodySchema>;
      const result = scenariosService.generateSampleScenario(body.category);
      res.json(result);
    },
  );

  return router;
}
