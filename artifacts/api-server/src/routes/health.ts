import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import type { HealthService } from "../services/health.service.js";

export function createLegacyHealthRouter(healthService: HealthService): IRouter {
  const router: IRouter = Router();

  router.get("/healthz", async (_req, res, next) => {
    try {
      const dbHealth = await healthService.getDatabaseHealth();
      const status =
        dbHealth.connected && dbHealth.migrationsOk && dbHealth.integrityOk ? "ok" : "degraded";
      const data = HealthCheckResponse.parse({ status });
      res.status(status === "ok" ? 200 : 503).json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
