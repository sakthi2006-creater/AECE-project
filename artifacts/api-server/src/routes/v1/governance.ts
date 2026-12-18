import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import type { DecisionsService } from "../../services/decisions.service.js";
import type { GovernanceService } from "../../services/governance.service.js";

const overrideBodySchema = z.object({
  decisionId: z.coerce.number().int().positive(),
  overrideDecision: z.enum(["APPROVED", "CONDITIONAL", "FLAGGED", "BLOCKED"]),
  reason: z.string().trim().min(3).max(2000),
});

export function createV1GovernanceRouter(
  governanceService: GovernanceService,
  decisionsService: DecisionsService,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();

  router.post(
    "/override",
    createAuthMiddleware(authService),
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "reviewer"]),
    validateRequest({ body: overrideBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof overrideBodySchema>;
        const existing = await decisionsService.getDecisionById(
          body.decisionId,
          req.resolvedWorkspaceId!,
        );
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
          actionSummary: `Overrode Decision #${updated.id} from ${existing.decision} to ${updated.overrideDecision}`,
          metadata: {
            originalDecision: existing.decision,
            overrideDecision: updated.overrideDecision,
            reason: body.reason,
            actorRole: req.workspaceRole,
            actorEmail: req.auth!.user.email,
          },
        });

        sendSuccess(req, res, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
