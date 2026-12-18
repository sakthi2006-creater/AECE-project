import { and, count, eq, gt, lt } from "drizzle-orm";
import {
  sessionsTable,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
  type AeceDatabase,
  type WorkspaceRole,
} from "@workspace/db";
import { AppError } from "../middlewares/errorHandler.js";

export interface PublicUser {
  id: number;
  email: string;
  displayName: string;
  isActive: boolean;
  createdAt: string;
}

export class AuthRepository {
  constructor(private readonly db: AeceDatabase) {}

  async countUsers(): Promise<number> {
    const rows = await this.db.select({ count: count() }).from(usersTable);
    return Number(rows[0]?.count ?? 0);
  }

  async findUserByEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    const rows = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  }

  async findUserById(id: number) {
    const rows = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async createUserWithInitialWorkspace(params: {
    email: string;
    displayName: string;
    passwordHash: string;
    workspaceName: string;
    workspaceSlug: string;
    role: WorkspaceRole;
    requireEmptyUsersTable?: boolean;
  }): Promise<{ user: PublicUser; workspaceId: number }> {
    return this.db.transaction((tx) => {
      if (params.requireEmptyUsersTable) {
        const currentCount = Number(
          tx.select({ count: count() }).from(usersTable).all()[0]?.count ?? 0,
        );
        if (currentCount > 0) {
          throw new AppError(
            403,
            "SETUP_ALREADY_COMPLETED",
            "Initial owner setup has already been completed.",
          );
        }
      }

      const [user] = tx
        .insert(usersTable)
        .values({
          email: params.email.trim().toLowerCase(),
          displayName: params.displayName.trim(),
          passwordHash: params.passwordHash,
          isActive: true,
        })
        .returning()
        .all();

      const [workspace] = tx
        .insert(workspacesTable)
        .values({
          slug: params.workspaceSlug,
          name: params.workspaceName,
          description: "Primary local ethical intelligence workspace",
          createdByUserId: user.id,
        })
        .returning()
        .all();

      tx.insert(workspaceMembersTable)
        .values({
          workspaceId: workspace.id,
          userId: user.id,
          role: params.role,
        })
        .run();

      return {
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          isActive: user.isActive,
          createdAt: user.createdAt.toISOString(),
        },
        workspaceId: workspace.id,
      };
    });
  }

  async createSession(params: {
    tokenHash: string;
    userId: number;
    activeWorkspaceId: number | null;
    expiresAt: Date;
  }) {
    const now = new Date();
    await this.db.delete(sessionsTable).where(lt(sessionsTable.expiresAt, now));
    const [session] = await this.db
      .insert(sessionsTable)
      .values({
        tokenHash: params.tokenHash,
        userId: params.userId,
        activeWorkspaceId: params.activeWorkspaceId,
        expiresAt: params.expiresAt,
      })
      .returning();
    return session;
  }

  async findValidSessionByTokenHash(tokenHash: string) {
    const now = new Date();
    const rows = await this.db
      .select({
        session: sessionsTable,
        user: usersTable,
      })
      .from(sessionsTable)
      .innerJoin(usersTable, eq(sessionsTable.userId, usersTable.id))
      .where(and(eq(sessionsTable.tokenHash, tokenHash), gt(sessionsTable.expiresAt, now)))
      .limit(1);

    return rows[0] ?? null;
  }

  async updateSessionWorkspace(sessionId: number, workspaceId: number) {
    await this.db
      .update(sessionsTable)
      .set({ activeWorkspaceId: workspaceId, lastSeenAt: new Date() })
      .where(eq(sessionsTable.id, sessionId));
  }

  async touchSessionLastSeen(sessionId: number) {
    await this.db
      .update(sessionsTable)
      .set({ lastSeenAt: new Date() })
      .where(eq(sessionsTable.id, sessionId));
  }

  async deleteSessionByTokenHash(tokenHash: string) {
    await this.db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, tokenHash));
  }
}
