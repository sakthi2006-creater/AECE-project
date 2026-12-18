import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { AppError, sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { RegistryRepository } from "../../repositories/registry.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";
import {
  isSafeHttpUrl,
  type WorkspaceOwnershipVerifier,
} from "../../repositories/workspace-ownership.js";

const safeDocUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === "" || isSafeHttpUrl(val), {
    message: "documentationUrl must use http:// or https://",
  });

const createSystemSchema = z.object({
  projectId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(160),
  purpose: z.string().trim().min(5).max(2000),
  ownerName: z.string().trim().min(2).max(120),
  domain: z.string().trim().max(64).optional(),
  riskTier: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]).optional(),
  deploymentStatus: z.enum(["SANDBOX", "STAGING", "PRODUCTION"]).optional(),
  lifecycleStatus: z.enum(["ACTIVE", "REVIEW", "RETIRED"]).optional(),
  documentationUrl: safeDocUrlSchema.optional(),
});

const updateSystemSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  purpose: z.string().trim().min(5).max(2000).optional(),
  ownerName: z.string().trim().min(2).max(120).optional(),
  domain: z.string().trim().min(1).max(64).optional(),
  riskTier: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]).optional(),
  deploymentStatus: z.enum(["SANDBOX", "STAGING", "PRODUCTION"]).optional(),
  lifecycleStatus: z.enum(["ACTIVE", "REVIEW", "RETIRED"]).optional(),
  documentationUrl: safeDocUrlSchema.nullable().optional(),
});

const systemIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const createModelSchema = z.object({
  aiSystemId: z.coerce.number().int().positive().optional(),
  provider: z.string().trim().min(1).max(64),
  modelIdentifier: z.string().trim().min(1).max(160),
  version: z.string().trim().max(64).optional(),
  isLocal: z.boolean().optional(),
  capabilities: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  limitations: z.string().trim().max(1000).optional(),
});

const createDatasetSchema = z.object({
  projectId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  rowCount: z.coerce.number().int().min(0).max(50_000_000).optional(),
  columnCount: z.coerce.number().int().min(0).max(10_000).optional(),
  schema: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
});

export function createV1AiSystemsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  registryRepo: RegistryRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const systems = await registryRepo.listAiSystems(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { systems });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/:id",
    validateRequest({ params: systemIdParamSchema }),
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof systemIdParamSchema>;
        const system = await registryRepo.getAiSystem(id, req.resolvedWorkspaceId!);
        if (!system) {
          throw new AppError(404, "AI_SYSTEM_NOT_FOUND", `AI System #${id} not found.`);
        }
        sendSuccess(req, res, system);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createSystemSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createSystemSchema>;
        await ownership.assertProjectInWorkspace(body.projectId, req.resolvedWorkspaceId!);
        const cleanDocUrl =
          body.documentationUrl && body.documentationUrl.length > 0 ? body.documentationUrl : null;
        const system = await registryRepo.createAiSystem({
          workspaceId: req.resolvedWorkspaceId!,
          userId: req.auth!.user.id,
          ...body,
          documentationUrl: cleanDocUrl,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "AI_SYSTEM_REGISTERED",
          resourceType: "ai_system",
          resourceId: String(system.id),
          actionSummary: `Registered AI System "${system.name}" (${system.riskTier})`,
        });
        sendSuccess(req, res, system, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ params: systemIdParamSchema, body: updateSystemSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof systemIdParamSchema>;
        const body = req.body as z.infer<typeof updateSystemSchema>;
        const cleanDocUrl =
          body.documentationUrl === undefined
            ? undefined
            : body.documentationUrl && body.documentationUrl.length > 0
              ? body.documentationUrl
              : null;
        const updated = await registryRepo.updateAiSystem({
          id,
          workspaceId: req.resolvedWorkspaceId!,
          ...body,
          documentationUrl: cleanDocUrl,
        });
        if (!updated) {
          throw new AppError(404, "AI_SYSTEM_NOT_FOUND", `AI System #${id} not found.`);
        }
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "AI_SYSTEM_UPDATED",
          resourceType: "ai_system",
          resourceId: String(updated.id),
          actionSummary: `Updated AI System "${updated.name}" (${updated.riskTier}, ${updated.deploymentStatus})`,
        });
        sendSuccess(req, res, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    "/:id",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    validateRequest({ params: systemIdParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as unknown as z.infer<typeof systemIdParamSchema>;
        const deleted = await registryRepo.deleteAiSystem(id, req.resolvedWorkspaceId!);
        if (!deleted) {
          throw new AppError(404, "AI_SYSTEM_NOT_FOUND", `AI System #${id} not found.`);
        }
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "AI_SYSTEM_DELETED",
          resourceType: "ai_system",
          resourceId: String(deleted.id),
          actionSummary: `Removed AI System "${deleted.name}"`,
        });
        sendSuccess(req, res, { deletedId: deleted.id });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createV1ModelsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  registryRepo: RegistryRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const models = await registryRepo.listModels(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { models });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createModelSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createModelSchema>;
        await ownership.assertAiSystemInWorkspace(body.aiSystemId, req.resolvedWorkspaceId!);
        const model = await registryRepo.createModel({
          workspaceId: req.resolvedWorkspaceId!,
          ...body,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "MODEL_REGISTERED",
          resourceType: "model",
          resourceId: String(model.id),
          actionSummary: `Registered model "${model.provider}:${model.modelIdentifier}"`,
        });
        sendSuccess(req, res, model, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createV1DatasetsRouter(
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  registryRepo: RegistryRepository,
  auditRepo: AuditRepository,
  ownership: WorkspaceOwnershipVerifier,
): IRouter {
  const router: IRouter = Router();
  router.use(createAuthMiddleware(authService));

  router.get("/", createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES), async (req, res, next) => {
    try {
      const datasets = await registryRepo.listDatasets(req.resolvedWorkspaceId!);
      sendSuccess(req, res, { datasets });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/",
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: createDatasetSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createDatasetSchema>;
        await ownership.assertProjectInWorkspace(body.projectId, req.resolvedWorkspaceId!);
        const dataset = await registryRepo.createDataset({
          workspaceId: req.resolvedWorkspaceId!,
          userId: req.auth!.user.id,
          ...body,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "DATASET_REGISTERED",
          resourceType: "dataset",
          resourceId: String(dataset.id),
          actionSummary: `Registered dataset schema "${dataset.name}" (${dataset.rowCount} rows)`,
        });
        sendSuccess(req, res, dataset, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
