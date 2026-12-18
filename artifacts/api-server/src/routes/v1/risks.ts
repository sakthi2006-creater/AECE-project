import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { AppError, sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../../repositories/workspace-ownership.js";
import type { RisksRepository } from "../../repositories/risks.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

const riskIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const createRiskSchema = z.object({
  aiSystemId: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(4000).optional(),
  category: z.string().trim().min(2).max(120),
  nistFunction: z.enum(["GOVERN", "MAP", "MEASURE", "MANAGE"]).default("MAP"),
  likelihood: z.coerce.number().int().min(1).max(5),
  impact: z.coerce.number().int().min(1).max(5),
  residualLikelihood: z.coerce.number().int().min(1).max(5).optional(),
  residualImpact: z.coerce.number().int().min(1).max(5).optional(),
  ownerName: z.string().trim().min(2).max(160),
  evidenceRefs: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  mitigationPlan: z.string().trim().min(3).max(4000),
  status: z.enum(["OPEN", "IN_PROGRESS", "MITIGATED"]).default("OPEN"),
  reviewDate: z.string().trim().regex(isoDateRegex, "reviewDate must be YYYY-MM-DD").optional(),
});

const updateRiskSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  category: z.string().trim().min(2).max(120).optional(),
  nistFunction: z.enum(["GOVERN", "MAP", "MEASURE", "MANAGE"]).optional(),
  likelihood: z.coerce.number().int().min(1).max(5).optional(),
  impact: z.coerce.number().int().min(1).max(5).optional(),
  residualLikelihood: z.coerce.number().int().min(1).max(5).optional(),
  residualImpact: z.coerce.number().int().min(1).max(5).optional(),
  ownerName: z.string().trim().min(2).max(160).optional(),
  evidenceRefs: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  mitigationPlan: z.string().trim().min(3).max(4000).optional(),
  status: z.enum(["OPEN", "IN_PROGRESS", "MITIGATED"]).optional(),
  reviewDate: z.string().trim().regex(isoDateRegex, "reviewDate must be YYYY-MM-DD").optional(),
});

export function createV1RisksRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  risksRepo: RisksRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const risks = await risksRepo.listByWorkspace(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { risks });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/:id",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: riskIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof riskIdParamSchema>;
        const risk = await risksRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!risk) {
          throw new AppError(404, "RISK_NOT_FOUND", `Risk #${id} not found.`);
        }
        sendSuccess(req, res, risk);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createRiskSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createRiskSchema>;
        await ownership.assertAiSystemInWorkspace(body.aiSystemId, req.resolvedWorkspaceId!);
        const risk = await risksRepo.create({
          workspaceId: req.resolvedWorkspaceId!,
          userId: req.auth!.user.id,
          actorLabel: req.auth!.user.displayName,
          ...body,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "RISK_CREATED",
          resourceType: "risk",
          resourceId: String(risk.id),
          actionSummary: `Logged risk "${risk.title}" (${risk.residualSeverity}, residual ${risk.residualScore})`,
          metadata: {
            category: risk.category,
            nistFunction: risk.nistFunction,
            inherentScore: risk.inherentScore,
            residualScore: risk.residualScore,
            residualSeverity: risk.residualSeverity,
          },
        });

        sendSuccess(req, res, risk, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ params: riskIdParamSchema, body: updateRiskSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof riskIdParamSchema>;
        const body = req.body as z.infer<typeof updateRiskSchema>;
        const result = await risksRepo.updateInWorkspace({
          id,
          workspaceId: req.resolvedWorkspaceId!,
          actorLabel: req.auth!.user.displayName,
          ...body,
        });

        if (!result) {
          throw new AppError(404, "RISK_NOT_FOUND", `Risk #${id} not found.`);
        }

        const statusChanged = result.previous.status !== result.updated.status;
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: statusChanged ? "RISK_STATUS_CHANGED" : "RISK_UPDATED",
          resourceType: "risk",
          resourceId: String(result.updated.id),
          actionSummary: statusChanged
            ? `Changed risk "${result.updated.title}" status from ${result.previous.status} to ${result.updated.status}`
            : `Updated risk "${result.updated.title}" (residual ${result.updated.residualScore}, ${result.updated.residualSeverity})`,
          metadata: {
            previousStatus: result.previous.status,
            nextStatus: result.updated.status,
            residualScore: result.updated.residualScore,
            residualSeverity: result.updated.residualSeverity,
          },
        });

        sendSuccess(req, res, result.updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    "/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    validateRequest({ params: riskIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof riskIdParamSchema>;
        const deleted = await risksRepo.deleteInWorkspace(id, req.resolvedWorkspaceId!);
        if (!deleted) {
          throw new AppError(404, "RISK_NOT_FOUND", `Risk #${id} not found.`);
        }

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "RISK_DELETED",
          resourceType: "risk",
          resourceId: String(deleted.id),
          actionSummary: `Deleted risk "${deleted.title}"`,
          metadata: { category: deleted.category },
        });

        sendSuccess(req, res, { deletedId: deleted.id });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
