import { randomBytes } from "node:crypto";
import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { WORKSPACE_ROLES } from "@workspace/db";
import { validateRequest } from "../../middlewares/validate.js";
import { AppError, sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../../middlewares/auth.js";
import type { AuthService } from "../../services/auth.service.js";
import type { AuthRepository } from "../../repositories/auth.repository.js";
import type { WorkspacesRepository } from "../../repositories/workspaces.repository.js";
import type { AuditRepository } from "../../repositories/audit.repository.js";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
});

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

const workspaceIdParamSchema = z.object({
  workspaceId: z.coerce.number().int().positive(),
});

const memberParamSchema = z.object({
  workspaceId: z.coerce.number().int().positive(),
  memberId: z.coerce.number().int().positive(),
});

const addMemberSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(WORKSPACE_ROLES),
});

export function createV1WorkspacesRouter(
  authService: AuthService,
  authRepo: AuthRepository,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.use(requireAuth);

  router.get("/", async (req, res, next) => {
    try {
      const workspaces = await workspacesRepo.listForUser(req.auth!.user.id);
      sendSuccess(req, res, { workspaces });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateRequest({ body: createWorkspaceSchema }), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createWorkspaceSchema>;
      const slugBase =
        body.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40) || "workspace";
      const ws = await workspacesRepo.createWorkspace({
        name: body.name,
        slug: `${slugBase}-${randomBytes(3).toString("hex")}`,
        description: body.description ?? null,
        userId: req.auth!.user.id,
      });
      await auditRepo.append({
        workspaceId: ws.id,
        actorUserId: req.auth!.user.id,
        eventType: "WORKSPACE_CREATED",
        resourceType: "workspace",
        resourceId: String(ws.id),
        actionSummary: `Created workspace "${ws.name}"`,
      });
      sendSuccess(req, res, ws, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:workspaceId",
    validateRequest({ params: workspaceIdParamSchema, body: updateWorkspaceSchema }),
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof updateWorkspaceSchema>;
        const updated = await workspacesRepo.updateWorkspace({
          workspaceId: req.resolvedWorkspaceId!,
          name: body.name,
          description: body.description,
        });
        if (!updated) {
          throw new AppError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
        }
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "WORKSPACE_UPDATED",
          resourceType: "workspace",
          resourceId: String(updated.id),
          actionSummary: `Updated workspace profile "${updated.name}"`,
        });
        sendSuccess(req, res, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/:workspaceId/members",
    validateRequest({ params: workspaceIdParamSchema }),
    createWorkspaceGuard(workspacesRepo, WORKSPACE_ROLES),
    async (req, res, next) => {
      try {
        const members = await workspacesRepo.listMembers(req.resolvedWorkspaceId!);
        sendSuccess(req, res, { members });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/:workspaceId/members",
    validateRequest({ params: workspaceIdParamSchema, body: addMemberSchema }),
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof addMemberSchema>;
        const targetUser = await authRepo.findUserByEmail(body.email);
        if (!targetUser) {
          throw new AppError(404, "USER_NOT_FOUND", `No registered user found for ${body.email}.`);
        }

        const existingMembership = await workspacesRepo.getMembership(
          req.resolvedWorkspaceId!,
          targetUser.id,
        );
        if (
          req.workspaceRole !== "owner" &&
          (body.role === "owner" || existingMembership?.role === "owner")
        ) {
          throw new AppError(
            403,
            "OWNER_ROLE_REQUIRED",
            "Only a workspace owner can assign or modify owner memberships.",
          );
        }
        if (existingMembership?.role === "owner" && body.role !== "owner") {
          const ownerCount = await workspacesRepo.countOwners(req.resolvedWorkspaceId!);
          if (ownerCount <= 1) {
            throw new AppError(
              400,
              "LAST_OWNER_PROTECTED",
              "Cannot demote the sole owner of a workspace.",
            );
          }
        }

        const member = await workspacesRepo.upsertMember({
          workspaceId: req.resolvedWorkspaceId!,
          userId: targetUser.id,
          role: body.role,
        });
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "WORKSPACE_MEMBER_UPDATED",
          resourceType: "workspace_member",
          resourceId: String(member.id),
          actionSummary: `Assigned role "${body.role}" to ${targetUser.email}`,
        });
        sendSuccess(req, res, member, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    "/:workspaceId/members/:memberId",
    validateRequest({ params: memberParamSchema }),
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator"]),
    async (req, res, next) => {
      try {
        const { memberId } = req.params as unknown as z.infer<typeof memberParamSchema>;
        const members = await workspacesRepo.listMembers(req.resolvedWorkspaceId!);
        const target = members.find((m) => m.id === memberId);
        if (!target) {
          throw new AppError(404, "MEMBER_NOT_FOUND", `Member #${memberId} not found.`);
        }
        if (target.role === "owner") {
          if (req.workspaceRole !== "owner") {
            throw new AppError(403, "OWNER_ROLE_REQUIRED", "Only an owner can remove an owner.");
          }
          const ownerCount = await workspacesRepo.countOwners(req.resolvedWorkspaceId!);
          if (ownerCount <= 1) {
            throw new AppError(400, "LAST_OWNER_PROTECTED", "Cannot remove the sole owner.");
          }
        }
        await workspacesRepo.removeMember(req.resolvedWorkspaceId!, memberId);
        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "WORKSPACE_MEMBER_REMOVED",
          resourceType: "workspace_member",
          resourceId: String(memberId),
          actionSummary: `Removed ${target.email} (${target.role}) from workspace`,
        });
        sendSuccess(req, res, { deletedId: memberId });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
