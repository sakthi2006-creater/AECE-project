import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import { validateRequest } from "../../middlewares/validate.js";
import { sendSuccess } from "../../middlewares/errorHandler.js";
import { createAuthMiddleware, extractSessionToken, SESSION_COOKIE_NAME } from "../../middlewares/auth.js";
import { createRateLimiter } from "../../middlewares/rateLimit.js";
import type { AuthService } from "../../services/auth.service.js";
import type { AppConfig } from "../../config/env.js";

const setupBodySchema = z.object({
  email: z.string().trim().email().max(320),
  displayName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  workspaceName: z.string().trim().min(2).max(120).optional(),
});

const loginBodySchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
});

const switchWorkspaceBodySchema = z.object({
  workspaceId: z.coerce.number().int().positive(),
});

function setSessionCookie(res: import("express").Response, token: string, expiresAt: Date, isProduction: boolean) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    expires: expiresAt,
  });
}

export function createV1AuthRouter(authService: AuthService, config: AppConfig): IRouter {
  const router: IRouter = Router();
  const requireAuth = createAuthMiddleware(authService);
  const authRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: config.isProduction ? 20 : 120,
    keyPrefix: "auth",
  });

  router.get("/me", async (req, res, next) => {
    try {
      const setupRequired = await authService.isSetupRequired();
      const token = extractSessionToken(req);
      const resolved = await authService.resolveSession(token);
      sendSuccess(req, res, {
        authenticated: Boolean(resolved),
        setupRequired,
        user: resolved?.user ?? null,
        activeWorkspaceId: resolved?.activeWorkspaceId ?? null,
        workspaces: resolved?.workspaces ?? [],
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/setup", authRateLimit, validateRequest({ body: setupBodySchema }), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof setupBodySchema>;
      const result = await authService.setupInitialOwner(body);
      setSessionCookie(res, result.token, result.expiresAt, config.isProduction);
      sendSuccess(
        req,
        res,
        {
          user: result.user,
          activeWorkspaceId: result.activeWorkspaceId,
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  router.post("/register", authRateLimit, validateRequest({ body: setupBodySchema }), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof setupBodySchema>;
      const result = await authService.registerUser(body);
      setSessionCookie(res, result.token, result.expiresAt, config.isProduction);
      sendSuccess(
        req,
        res,
        {
          user: result.user,
          activeWorkspaceId: result.activeWorkspaceId,
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", authRateLimit, validateRequest({ body: loginBodySchema }), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof loginBodySchema>;
      const result = await authService.login(body);
      setSessionCookie(res, result.token, result.expiresAt, config.isProduction);
      sendSuccess(req, res, {
        user: result.user,
        activeWorkspaceId: result.activeWorkspaceId,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/logout", async (req, res, next) => {
    try {
      const token = extractSessionToken(req);
      await authService.logout(token);
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.isProduction,
        path: "/",
      });
      sendSuccess(req, res, { loggedOut: true });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/switch-workspace",
    requireAuth,
    validateRequest({ body: switchWorkspaceBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof switchWorkspaceBodySchema>;
        const membership = await authService.switchWorkspace(
          req.auth!.sessionId,
          req.auth!.user.id,
          body.workspaceId,
        );
        sendSuccess(req, res, {
          activeWorkspaceId: body.workspaceId,
          role: membership.role,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
