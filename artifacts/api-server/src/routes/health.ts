import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import type { HealthService } from "../services/health.service.js";

export function createLegacyHealthRouter(healthService: HealthService): IRouter {
  const router: IRouter = Router();

  router.get("/healthz", (_req, res) => {
    const dbHealth = healthService.getDatabaseHealth();
    const status = dbHealth.connected && dbHealth.integrityOk ? "ok" : "degraded";
    const data = HealthCheckResponse.parse({ status });
    res.status(status === "ok" ? 200 : 503).json(data);
  });

  return router;
}
