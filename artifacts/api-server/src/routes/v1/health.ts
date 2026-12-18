import { Router, type IRouter } from "express";
import type { HealthService } from "../../services/health.service.js";
import { buildResponseMeta, sendSuccess } from "../../middlewares/errorHandler.js";

export function createV1HealthRouter(healthService: HealthService): IRouter {
  const router: IRouter = Router();

  router.get("/live", (req, res) => {
    sendSuccess(req, res, healthService.getLiveness());
  });

  router.get("/ready", async (req, res, next) => {
    try {
      const readiness = await healthService.getReadiness();
      const statusCode = readiness.ready ? 200 : 503;
      res.status(statusCode).json({
        ok: readiness.ready,
        data: readiness,
        meta: buildResponseMeta(req),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/db", (req, res) => {
    const dbHealth = healthService.getDatabaseHealth();
    const statusCode = dbHealth.connected && dbHealth.integrityOk ? 200 : 503;
    res.status(statusCode).json({
      ok: dbHealth.connected && dbHealth.integrityOk,
      data: dbHealth,
      meta: buildResponseMeta(req),
    });
  });

  router.get("/ai", async (req, res, next) => {
    try {
      const aiStatus = await healthService.getAIProviderStatus();
      sendSuccess(req, res, aiStatus);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
