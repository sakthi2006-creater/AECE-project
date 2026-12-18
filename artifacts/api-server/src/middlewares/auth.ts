import type { NextFunction, Request, Response } from "express";
import type { WorkspaceRole } from "@workspace/db";
import { AppError } from "./errorHandler.js";
import type { AuthService } from "../services/auth.service.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";

export const SESSION_COOKIE_NAME = "aece_session";

export interface AuthenticatedContext {
  sessionId: number;
  user: {
    id: number;
    email: string;
    displayName: string;
    isActive: boolean;
    createdAt: string;
  };
  activeWorkspaceId: number | null;
  workspaces: Array<{
    id: number;
    slug: string;
    name: string;
    description: string | null;
    role: WorkspaceRole;
    createdAt: string;
  }>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
      workspaceRole?: WorkspaceRole;
      resolvedWorkspaceId?: number;
    }
  }
}

export function extractSessionToken(req: Request): string | undefined {
  const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.[
    SESSION_COOKIE_NAME
  ];
  if (cookieToken) return cookieToken;
  const authHeader = req.header("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

export function createAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractSessionToken(req);
      const resolved = await authService.resolveSession(token);
      if (!resolved) {
        next(new AppError(401, "AUTH_REQUIRED", "Authentication is required."));
        return;
      }
      req.auth = resolved;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createWorkspaceGuard(
  workspacesRepo: WorkspacesRepository,
  allowedRoles: readonly WorkspaceRole[],
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError(401, "AUTH_REQUIRED", "Authentication is required."));
        return;
      }

      const paramWs = req.params["workspaceId"];
      const headerWs = req.header("x-workspace-id");
      const rawWs = paramWs ?? headerWs ?? (req.auth.activeWorkspaceId ? String(req.auth.activeWorkspaceId) : undefined);

      if (!rawWs) {
        next(new AppError(400, "WORKSPACE_REQUIRED", "No active workspace selected."));
        return;
      }

      const workspaceId = Number(rawWs);
      if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
        next(new AppError(400, "INVALID_WORKSPACE_ID", "Invalid workspace identifier."));
        return;
      }

      const membership = await workspacesRepo.getMembership(workspaceId, req.auth.user.id);
      if (!membership) {
        next(
          new AppError(
            403,
            "WORKSPACE_FORBIDDEN",
            "Cross-workspace access denied: you are not a member of this workspace.",
          ),
        );
        return;
      }

      if (!allowedRoles.includes(membership.role)) {
        next(
          new AppError(
            403,
            "INSUFFICIENT_ROLE",
            `Role "${membership.role}" is not permitted to perform this action.`,
          ),
        );
        return;
      }

      req.resolvedWorkspaceId = workspaceId;
      req.workspaceRole = membership.role;
      next();
    } catch (err) {
      next(err);
    }
  };
}
