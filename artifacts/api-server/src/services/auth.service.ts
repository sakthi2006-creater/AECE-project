import { randomBytes } from "node:crypto";
import { AppError } from "../middlewares/errorHandler.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../lib/security/password.js";
import type { AuthRepository, PublicUser } from "../repositories/auth.repository.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function slugifyWorkspace(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "workspace";
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly workspacesRepo: WorkspacesRepository,
    private readonly auditRepo: AuditRepository,
  ) {}

  async isSetupRequired(): Promise<boolean> {
    return (await this.authRepo.countUsers()) === 0;
  }

  async setupInitialOwner(params: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }): Promise<{ user: PublicUser; activeWorkspaceId: number; token: string; expiresAt: Date }> {
    const existingCount = await this.authRepo.countUsers();
    if (existingCount > 0) {
      throw new AppError(
        403,
        "SETUP_ALREADY_COMPLETED",
        "Initial owner setup has already been completed.",
      );
    }

    const wsName = params.workspaceName?.trim() || "Primary Ethical Governance Workspace";
    const { user, workspaceId } = await this.authRepo.createUserWithInitialWorkspace({
      email: params.email,
      displayName: params.displayName,
      passwordHash: hashPassword(params.password),
      workspaceName: wsName,
      workspaceSlug: slugifyWorkspace(wsName),
      role: "owner",
      requireEmptyUsersTable: true,
    });

    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.authRepo.createSession({
      tokenHash: hashSessionToken(token),
      userId: user.id,
      activeWorkspaceId: workspaceId,
      expiresAt,
    });

    await this.auditRepo.append({
      workspaceId,
      actorUserId: user.id,
      eventType: "OWNER_BOOTSTRAP",
      resourceType: "workspace",
      resourceId: String(workspaceId),
      actionSummary: `Initial owner (${user.email}) initialized workspace "${wsName}"`,
    });

    return { user, activeWorkspaceId: workspaceId, token, expiresAt };
  }

  async registerUser(params: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }): Promise<{ user: PublicUser; activeWorkspaceId: number; token: string; expiresAt: Date }> {
    const existing = await this.authRepo.findUserByEmail(params.email);
    if (existing) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");
    }

    const wsName = params.workspaceName?.trim() || `${params.displayName.trim()}'s Workspace`;
    const { user, workspaceId } = await this.authRepo.createUserWithInitialWorkspace({
      email: params.email,
      displayName: params.displayName,
      passwordHash: hashPassword(params.password),
      workspaceName: wsName,
      workspaceSlug: slugifyWorkspace(wsName),
      role: "owner",
    });

    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.authRepo.createSession({
      tokenHash: hashSessionToken(token),
      userId: user.id,
      activeWorkspaceId: workspaceId,
      expiresAt,
    });

    await this.auditRepo.append({
      workspaceId,
      actorUserId: user.id,
      eventType: "USER_REGISTERED",
      resourceType: "user",
      resourceId: String(user.id),
      actionSummary: `Registered user ${user.email}`,
    });

    return { user, activeWorkspaceId: workspaceId, token, expiresAt };
  }

  async login(params: {
    email: string;
    password: string;
  }): Promise<{ user: PublicUser; activeWorkspaceId: number | null; token: string; expiresAt: Date }> {
    const user = await this.authRepo.findUserByEmail(params.email);
    if (!user || !user.isActive || !verifyPassword(params.password, user.passwordHash)) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    const memberships = await this.workspacesRepo.listForUser(user.id);
    const activeWorkspaceId = memberships[0]?.id ?? null;

    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.authRepo.createSession({
      tokenHash: hashSessionToken(token),
      userId: user.id,
      activeWorkspaceId,
      expiresAt,
    });

    await this.auditRepo.append({
      workspaceId: activeWorkspaceId,
      actorUserId: user.id,
      eventType: "USER_LOGIN",
      resourceType: "session",
      resourceId: String(user.id),
      actionSummary: `User ${user.email} signed in`,
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        isActive: user.isActive,
        createdAt: user.createdAt.toISOString(),
      },
      activeWorkspaceId,
      token,
      expiresAt,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.authRepo.deleteSessionByTokenHash(hashSessionToken(rawToken));
  }

  async resolveSession(rawToken: string | undefined) {
    if (!rawToken) return null;
    const found = await this.authRepo.findValidSessionByTokenHash(hashSessionToken(rawToken));
    if (!found || !found.user.isActive) return null;
    if (Date.now() - found.session.lastSeenAt.getTime() > 60_000) {
      await this.authRepo.touchSessionLastSeen(found.session.id);
    }
    const workspaces = await this.workspacesRepo.listForUser(found.user.id);
    const activeWorkspaceId =
      found.session.activeWorkspaceId &&
      workspaces.some((w) => w.id === found.session.activeWorkspaceId)
        ? found.session.activeWorkspaceId
        : (workspaces[0]?.id ?? null);

    return {
      sessionId: found.session.id,
      user: {
        id: found.user.id,
        email: found.user.email,
        displayName: found.user.displayName,
        isActive: found.user.isActive,
        createdAt: found.user.createdAt.toISOString(),
      },
      activeWorkspaceId,
      workspaces,
    };
  }

  async switchWorkspace(sessionId: number, userId: number, workspaceId: number) {
    const membership = await this.workspacesRepo.getMembership(workspaceId, userId);
    if (!membership) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        "You do not have access to the requested workspace.",
      );
    }
    await this.authRepo.updateSessionWorkspace(sessionId, workspaceId);
    return membership;
  }
}
