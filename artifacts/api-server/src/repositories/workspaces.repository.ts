import { and, count, eq } from "drizzle-orm";
import {
  projectsTable,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
  type AeceDatabase,
  type WorkspaceRole,
} from "@workspace/db";

export class WorkspacesRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listForUser(userId: number) {
    const rows = await this.db
      .select({
        id: workspacesTable.id,
        slug: workspacesTable.slug,
        name: workspacesTable.name,
        description: workspacesTable.description,
        role: workspaceMembersTable.role,
        createdAt: workspacesTable.createdAt,
      })
      .from(workspaceMembersTable)
      .innerJoin(workspacesTable, eq(workspaceMembersTable.workspaceId, workspacesTable.id))
      .where(eq(workspaceMembersTable.userId, userId));

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getMembership(workspaceId: number, userId: number) {
    const rows = await this.db
      .select()
      .from(workspaceMembersTable)
      .where(
        and(
          eq(workspaceMembersTable.workspaceId, workspaceId),
          eq(workspaceMembersTable.userId, userId),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async createWorkspace(params: {
    name: string;
    slug: string;
    description?: string | null;
    userId: number;
  }) {
    return this.db.transaction((tx) => {
      const [ws] = tx
        .insert(workspacesTable)
        .values({
          name: params.name.trim(),
          slug: params.slug,
          description: params.description ?? null,
          createdByUserId: params.userId,
        })
        .returning()
        .all();

      tx.insert(workspaceMembersTable)
        .values({
          workspaceId: ws.id,
          userId: params.userId,
          role: "owner",
        })
        .run();

      return {
        id: ws.id,
        slug: ws.slug,
        name: ws.name,
        description: ws.description,
        role: "owner" as WorkspaceRole,
        createdAt: ws.createdAt.toISOString(),
      };
    });
  }

  async listMembers(workspaceId: number) {
    const rows = await this.db
      .select({
        id: workspaceMembersTable.id,
        userId: usersTable.id,
        email: usersTable.email,
        displayName: usersTable.displayName,
        role: workspaceMembersTable.role,
        createdAt: workspaceMembersTable.createdAt,
      })
      .from(workspaceMembersTable)
      .innerJoin(usersTable, eq(workspaceMembersTable.userId, usersTable.id))
      .where(eq(workspaceMembersTable.workspaceId, workspaceId));

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async upsertMember(params: {
    workspaceId: number;
    userId: number;
    role: WorkspaceRole;
  }) {
    const existing = await this.getMembership(params.workspaceId, params.userId);
    if (existing) {
      const [updated] = await this.db
        .update(workspaceMembersTable)
        .set({ role: params.role })
        .where(eq(workspaceMembersTable.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await this.db
      .insert(workspaceMembersTable)
      .values({
        workspaceId: params.workspaceId,
        userId: params.userId,
        role: params.role,
      })
      .returning();
    return created;
  }

  async countOwners(workspaceId: number): Promise<number> {
    const rows = await this.db
      .select({ count: count() })
      .from(workspaceMembersTable)
      .where(
        and(
          eq(workspaceMembersTable.workspaceId, workspaceId),
          eq(workspaceMembersTable.role, "owner"),
        ),
      );
    return Number(rows[0]?.count ?? 0);
  }

  async updateWorkspace(params: { workspaceId: number; name?: string; description?: string | null }) {
    const existing = await this.db
      .select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, params.workspaceId))
      .limit(1);
    const current = existing[0];
    if (!current) return null;

    const [updated] = await this.db
      .update(workspacesTable)
      .set({
        name: params.name !== undefined ? params.name.trim() : current.name,
        description: params.description !== undefined ? params.description : current.description,
      })
      .where(eq(workspacesTable.id, params.workspaceId))
      .returning();

    return {
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async removeMember(workspaceId: number, memberId: number) {
    const rows = await this.db
      .select()
      .from(workspaceMembersTable)
      .where(
        and(
          eq(workspaceMembersTable.id, memberId),
          eq(workspaceMembersTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;

    await this.db
      .delete(workspaceMembersTable)
      .where(eq(workspaceMembersTable.id, existing.id));
    return existing;
  }

  async listProjects(workspaceId: number) {
    const rows = await this.db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.workspaceId, workspaceId));

    return rows.map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      name: p.name,
      description: p.description,
      domain: p.domain,
      createdByUserId: p.createdByUserId,
      createdAt: p.createdAt.toISOString(),
    }));
  }

  async createProject(params: {
    workspaceId: number;
    name: string;
    description?: string | null;
    domain?: string;
    userId: number;
  }) {
    const [created] = await this.db
      .insert(projectsTable)
      .values({
        workspaceId: params.workspaceId,
        name: params.name.trim(),
        description: params.description ?? null,
        domain: params.domain?.trim() || "general",
        createdByUserId: params.userId,
      })
      .returning();

    return {
      id: created.id,
      workspaceId: created.workspaceId,
      name: created.name,
      description: created.description,
      domain: created.domain,
      createdByUserId: created.createdByUserId,
      createdAt: created.createdAt.toISOString(),
    };
  }
}
