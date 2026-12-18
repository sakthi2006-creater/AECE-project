import { and, desc, eq } from "drizzle-orm";
import {
  aiSystemsTable,
  datasetsTable,
  modelsTable,
  type AeceDatabase,
} from "@workspace/db";

export class RegistryRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listAiSystems(workspaceId: number) {
    const rows = await this.db
      .select()
      .from(aiSystemsTable)
      .where(eq(aiSystemsTable.workspaceId, workspaceId))
      .orderBy(desc(aiSystemsTable.createdAt));

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async getAiSystem(id: number, workspaceId: number) {
    const rows = await this.db
      .select()
      .from(aiSystemsTable)
      .where(and(eq(aiSystemsTable.id, id), eq(aiSystemsTable.workspaceId, workspaceId)))
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  async createAiSystem(params: {
    workspaceId: number;
    projectId?: number | null;
    name: string;
    purpose: string;
    ownerName: string;
    domain?: string;
    riskTier?: string;
    deploymentStatus?: string;
    lifecycleStatus?: string;
    documentationUrl?: string | null;
    userId: number;
  }) {
    const [created] = await this.db
      .insert(aiSystemsTable)
      .values({
        workspaceId: params.workspaceId,
        projectId: params.projectId ?? null,
        name: params.name.trim(),
        purpose: params.purpose.trim(),
        ownerName: params.ownerName.trim(),
        domain: params.domain?.trim() || "general",
        riskTier: params.riskTier ?? "MODERATE",
        deploymentStatus: params.deploymentStatus ?? "SANDBOX",
        lifecycleStatus: params.lifecycleStatus ?? "REVIEW",
        documentationUrl: params.documentationUrl ?? null,
        createdByUserId: params.userId,
      })
      .returning();

    return {
      ...created,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateAiSystem(params: {
    id: number;
    workspaceId: number;
    name?: string;
    purpose?: string;
    ownerName?: string;
    domain?: string;
    riskTier?: string;
    deploymentStatus?: string;
    lifecycleStatus?: string;
    documentationUrl?: string | null;
  }) {
    const existingRows = await this.db
      .select()
      .from(aiSystemsTable)
      .where(
        and(eq(aiSystemsTable.id, params.id), eq(aiSystemsTable.workspaceId, params.workspaceId)),
      )
      .limit(1);
    const current = existingRows[0];
    if (!current) return null;

    const [updated] = await this.db
      .update(aiSystemsTable)
      .set({
        name: params.name !== undefined ? params.name.trim() : current.name,
        purpose: params.purpose !== undefined ? params.purpose.trim() : current.purpose,
        ownerName: params.ownerName !== undefined ? params.ownerName.trim() : current.ownerName,
        domain: params.domain !== undefined ? params.domain.trim() || "general" : current.domain,
        riskTier: params.riskTier ?? current.riskTier,
        deploymentStatus: params.deploymentStatus ?? current.deploymentStatus,
        lifecycleStatus: params.lifecycleStatus ?? current.lifecycleStatus,
        documentationUrl:
          params.documentationUrl !== undefined
            ? params.documentationUrl
            : current.documentationUrl,
        updatedAt: new Date(),
      })
      .where(
        and(eq(aiSystemsTable.id, params.id), eq(aiSystemsTable.workspaceId, params.workspaceId)),
      )
      .returning();

    return {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteAiSystem(id: number, workspaceId: number) {
    const existing = await this.getAiSystem(id, workspaceId);
    if (!existing) return null;
    await this.db
      .delete(aiSystemsTable)
      .where(and(eq(aiSystemsTable.id, id), eq(aiSystemsTable.workspaceId, workspaceId)));
    return existing;
  }

  async listModels(workspaceId: number) {
    const rows = await this.db
      .select()
      .from(modelsTable)
      .where(eq(modelsTable.workspaceId, workspaceId))
      .orderBy(desc(modelsTable.createdAt));

    return rows.map((m) => ({
      ...m,
      capabilities: JSON.parse(m.capabilitiesJson) as string[],
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async createModel(params: {
    workspaceId: number;
    aiSystemId?: number | null;
    provider: string;
    modelIdentifier: string;
    version?: string;
    isLocal?: boolean;
    capabilities?: string[];
    limitations?: string | null;
  }) {
    const [created] = await this.db
      .insert(modelsTable)
      .values({
        workspaceId: params.workspaceId,
        aiSystemId: params.aiSystemId ?? null,
        provider: params.provider.trim(),
        modelIdentifier: params.modelIdentifier.trim(),
        version: params.version?.trim() || "1.0",
        isLocal: params.isLocal ?? true,
        capabilitiesJson: JSON.stringify(params.capabilities ?? []),
        limitations: params.limitations ?? null,
      })
      .returning();

    return {
      ...created,
      capabilities: JSON.parse(created.capabilitiesJson) as string[],
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listDatasets(workspaceId: number) {
    const rows = await this.db
      .select()
      .from(datasetsTable)
      .where(eq(datasetsTable.workspaceId, workspaceId))
      .orderBy(desc(datasetsTable.createdAt));

    return rows.map((d) => ({
      ...d,
      schema: JSON.parse(d.schemaJson) as unknown[],
      createdAt: d.createdAt.toISOString(),
    }));
  }

  async createDataset(params: {
    workspaceId: number;
    projectId?: number | null;
    name: string;
    description?: string | null;
    rowCount?: number;
    columnCount?: number;
    schema?: unknown[];
    userId: number;
  }) {
    const [created] = await this.db
      .insert(datasetsTable)
      .values({
        workspaceId: params.workspaceId,
        projectId: params.projectId ?? null,
        name: params.name.trim(),
        description: params.description ?? null,
        sourceType: "csv",
        rowCount: params.rowCount ?? 0,
        columnCount: params.columnCount ?? 0,
        schemaJson: JSON.stringify(params.schema ?? []),
        createdByUserId: params.userId,
      })
      .returning();

    return {
      ...created,
      schema: JSON.parse(created.schemaJson) as unknown[],
      createdAt: created.createdAt.toISOString(),
    };
  }
}
