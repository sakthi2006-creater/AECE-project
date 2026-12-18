import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../middlewares/validate.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../middlewares/auth.js";
import type { AuthService } from "../services/auth.service.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";
import type { DecisionsService } from "../services/decisions.service.js";
import type { GovernanceService } from "../services/governance.service.js";
import type { HealthService } from "../services/health.service.js";
import { getUptime } from "../lib/websocket.js";

const legacyOverrideBodySchema = z.object({
  decisionId: z.coerce.number().int().positive(),
  overrideDecision: z.enum(["APPROVED", "CONDITIONAL", "FLAGGED", "BLOCKED"]),
  reason: z.string().trim().min(3).max(2000),
});

export function createLegacyGovernanceRouter(
  decisionsService: DecisionsService,
  governanceService: GovernanceService,
  healthService: HealthService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.get(
    "/system-status",
    requireAuth,
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const [stats, aiStatus] = await Promise.all([
          decisionsService.getSummaryStats(req.resolvedWorkspaceId!),
          healthService.getAIProviderStatus(),
        ]);

        res.json({
          status: "online",
          totalDecisions: stats.totalDecisions,
          approvedCount: stats.approvedCount,
          conditionalCount: stats.conditionalCount,
          flaggedCount: stats.flaggedCount,
          blockedCount: stats.blockedCount,
          averageScore: stats.averageScore,
          llmAvailable: aiStatus.available,
          uptime: getUptime(),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/override",
    requireAuth,
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "reviewer"]),
    validateRequest({ body: legacyOverrideBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof legacyOverrideBodySchema>;
        const updated = await governanceService.overrideDecision({
          ...body,
          workspaceId: req.resolvedWorkspaceId!,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "DECISION_OVERRIDDEN",
          resourceType: "decision",
          resourceId: String(updated.id),
          actionSummary: `Overrode Decision #${updated.id} to ${updated.overrideDecision}`,
        });
        res.json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
