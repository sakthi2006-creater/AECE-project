import { Router, type IRouter } from "express";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { extractSessionToken } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { DecisionsService } from "../../services/decisions.service.js";
import type { HealthService } from "../../services/health.service.js";
import { PLATFORM_DIVISIONS } from "../../services/capabilities.service.js";
import { getUptime } from "../../lib/websocket.js";

export function createV1SystemRouter(
  decisionsService: DecisionsService,
  healthService: HealthService,
  authService: AuthService,
): IRouter {
  const router: IRouter = Router();

  router.get("/status", async (req, res, next) => {
    try {
      const token = extractSessionToken(req);
      const auth = await authService.resolveSession(token);

      const headerWs = req.header("x-workspace-id");
      const requestedWs = headerWs ? Number(headerWs) : null;
      const scopedWsId =
        auth && requestedWs && auth.workspaces.some((w) => w.id === requestedWs)
          ? requestedWs
          : auth?.activeWorkspaceId ?? null;

      const [stats, aiProvider, dbHealth] = await Promise.all([
        scopedWsId !== null
          ? decisionsService.getSummaryStats(scopedWsId)
          : Promise.resolve({
              totalDecisions: 0,
              approvedCount: 0,
              conditionalCount: 0,
              flaggedCount: 0,
              blockedCount: 0,
              averageScore: 0,
            }),
        healthService.getAIProviderStatus(),
        Promise.resolve(healthService.getDatabaseHealth()),
      ]);

      sendSuccess(req, res, {
        status: dbHealth.connected && dbHealth.integrityOk ? "online" : "degraded",
        version: "2.0.0-phase14",
        uptimeSeconds: getUptime(),
        database: dbHealth,
        aiProvider,
        stats,
        divisions: PLATFORM_DIVISIONS,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
