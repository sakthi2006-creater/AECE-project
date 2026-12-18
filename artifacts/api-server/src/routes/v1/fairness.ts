import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { AppError, sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { WorkspaceOwnershipVerifier } from "../../repositories/workspace-ownership.js";
import type { FairnessRepository } from "../../repositories/fairness.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

const evaluationIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const groupResultSchema = z
  .object({
    group: z.string().trim().min(1).max(160),
    eligibleCount: z.number().int().min(0).max(50_000_000),
    positiveCount: z.number().int().min(0).max(50_000_000),
    selectionRate: z.number().min(0).max(1).nullable(),
    selectionRatePct: z.number().min(0).max(100).nullable(),
    diffFromReference: z.number().min(-1).max(1).nullable(),
    ratioToReference: z.number().min(0).nullable(),
    smallSample: z.boolean(),
    unreliableSample: z.boolean(),
  })
  .refine((g) => g.positiveCount <= g.eligibleCount, {
    message: "positiveCount cannot exceed eligibleCount",
  });

const intersectionalCellSchema = z.object({
  label: z.string().trim().min(1).max(240),
  eligibleCount: z.number().int().min(0).max(50_000_000),
  positiveCount: z.number().int().min(0).max(50_000_000),
  ratePct: z.number().min(0).max(100).nullable(),
});

const intersectionalSchema = z.object({
  secondaryColumn: z.string().trim().min(1).max(120),
  sufficientData: z.boolean(),
  minCellCount: z.number().int().min(0),
  cells: z.array(intersectionalCellSchema).max(200),
});

const createFairnessEvaluationSchema = z.object({
  datasetId: z.coerce.number().int().positive().optional(),
  datasetName: z.string().trim().min(1).max(200),
  evaluationName: z.string().trim().min(2).max(200),
  protectedAttribute: z.string().trim().min(1).max(120),
  positiveOutcomeLabel: z.string().trim().min(1).max(120),
  referenceGroup: z.string().trim().min(1).max(160),
  comparisonConvention: z.string().trim().min(3).max(240),
  totalRows: z.number().int().min(1).max(50_000_000),
  evaluatedRows: z.number().int().min(0).max(50_000_000),
  excludedMissingGroupRows: z.number().int().min(0).max(50_000_000).default(0),
  excludedMissingOutcomeRows: z.number().int().min(0).max(50_000_000).default(0),
  excludedInvalidOutcomeRows: z.number().int().min(0).max(50_000_000).default(0),
  groupResults: z.array(groupResultSchema).min(1).max(100),
  intersectional: intersectionalSchema.nullable().optional(),
  demographicParityDifference: z.number().min(0).max(1).nullable(),
  disparateImpactRatio: z.number().min(0).max(1).nullable(),
  hasSmallSampleWarning: z.boolean().default(false),
  methodologyVersion: z.string().trim().min(3).max(80),
  scopeLimitations: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
});

function verifyFairnessMathConsistency(body: z.infer<typeof createFairnessEvaluationSchema>): void {
  if (body.evaluatedRows > body.totalRows) {
    throw new AppError(400, "INVALID_FAIRNESS_COUNTS", "evaluatedRows cannot exceed totalRows.");
  }
  const sumEligible = body.groupResults.reduce((acc, g) => acc + g.eligibleCount, 0);
  if (sumEligible !== body.evaluatedRows) {
    throw new AppError(
      400,
      "INVALID_FAIRNESS_COUNTS",
      "Sum of group eligibleCount values must equal evaluatedRows.",
    );
  }
  const rates: number[] = [];
  for (const g of body.groupResults) {
    const expectedRate = g.eligibleCount > 0 ? g.positiveCount / g.eligibleCount : null;
    if (expectedRate === null && g.selectionRate !== null) {
      throw new AppError(
        400,
        "INVALID_FAIRNESS_METRICS",
        `Group "${g.group}" has eligibleCount=0 so selectionRate must be null.`,
      );
    }
    if (expectedRate !== null) {
      if (g.selectionRate === null || Math.abs(g.selectionRate - expectedRate) > 0.002) {
        throw new AppError(
          400,
          "INVALID_FAIRNESS_METRICS",
          `Group "${g.group}" selectionRate does not match positiveCount / eligibleCount.`,
        );
      }
      rates.push(expectedRate);
    }
  }
  if (rates.length > 0) {
    const maxRate = Math.max(...rates);
    const minRate = Math.min(...rates);
    const expectedDp = Number((maxRate - minRate).toFixed(4));
    if (
      body.demographicParityDifference === null ||
      Math.abs(body.demographicParityDifference - expectedDp) > 0.002
    ) {
      throw new AppError(
        400,
        "INVALID_FAIRNESS_METRICS",
        "demographicParityDifference does not match max(rate) - min(rate).",
      );
    }
    const expectedDi = maxRate > 0 ? Number((minRate / maxRate).toFixed(4)) : null;
    if (expectedDi === null && body.disparateImpactRatio !== null) {
      throw new AppError(
        400,
        "INVALID_FAIRNESS_METRICS",
        "disparateImpactRatio must be null when max selection rate is 0.",
      );
    }
    if (
      expectedDi !== null &&
      (body.disparateImpactRatio === null || Math.abs(body.disparateImpactRatio - expectedDi) > 0.002)
    ) {
      throw new AppError(
        400,
        "INVALID_FAIRNESS_METRICS",
        "disparateImpactRatio does not match min(rate) / max(rate).",
      );
    }
  }
}

export function createV1FairnessRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  fairnessRepo: FairnessRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get(
    "/evaluations",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const evaluations = await fairnessRepo.listByWorkspace(req.resolvedWorkspaceId!);
        sendSuccess(req, res, { evaluations });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/evaluations/:id",
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    validateRequest({ params: evaluationIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof evaluationIdParamSchema>;
        const evaluation = await fairnessRepo.getByIdInWorkspace(id, req.resolvedWorkspaceId!);
        if (!evaluation) {
          throw new AppError(404, "FAIRNESS_EVALUATION_NOT_FOUND", `Evaluation #${id} not found.`);
        }
        sendSuccess(req, res, evaluation);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/evaluations",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createFairnessEvaluationSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createFairnessEvaluationSchema>;
        await ownership.assertDatasetInWorkspace(body.datasetId, req.resolvedWorkspaceId!);
        verifyFairnessMathConsistency(body);

        const saved = await fairnessRepo.create({
          workspaceId: req.resolvedWorkspaceId!,
          evaluatorUserId: req.auth!.user.id,
          evaluatorName: req.auth!.user.displayName,
          ...body,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "FAIRNESS_EVALUATION_SAVED",
          resourceType: "fairness_evaluation",
          resourceId: String(saved.id),
          actionSummary: `Saved fairness evaluation "${saved.evaluationName}" on "${saved.protectedAttribute}"`,
          metadata: {
            datasetName: saved.datasetName,
            protectedAttribute: saved.protectedAttribute,
            evaluatedRows: saved.evaluatedRows,
            demographicParityDifference: saved.demographicParityDifference,
            disparateImpactRatio: saved.disparateImpactRatio,
            methodologyVersion: saved.methodologyVersion,
          },
        });

        sendSuccess(req, res, saved, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    "/evaluations/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    validateRequest({ params: evaluationIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof evaluationIdParamSchema>;
        const deleted = await fairnessRepo.deleteInWorkspace(id, req.resolvedWorkspaceId!);
        if (!deleted) {
          throw new AppError(404, "FAIRNESS_EVALUATION_NOT_FOUND", `Evaluation #${id} not found.`);
        }
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "FAIRNESS_EVALUATION_DELETED",
          resourceType: "fairness_evaluation",
          resourceId: String(deleted.id),
          actionSummary: `Deleted fairness evaluation "${deleted.evaluationName}"`,
        });
        sendSuccess(req, res, { deletedId: deleted.id });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
