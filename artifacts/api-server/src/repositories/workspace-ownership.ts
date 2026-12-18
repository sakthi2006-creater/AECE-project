import { eq } from "drizzle-orm";
import {
  aiSystemsTable,
  datasetsTable,
  projectsTable,
  type AeceDatabase,
} from "@workspace/db";
import { AppError } from "../middlewares/errorHandler.js";

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export class WorkspaceOwnershipVerifier {
  constructor(private readonly db: AeceDatabase) {}

  async assertProjectInWorkspace(projectId: number | undefined | null, workspaceId: number): Promise<void> {
    if (projectId === undefined || projectId === null) return;
    const rows = await this.db
      .select({ id: projectsTable.id, workspaceId: projectsTable.workspaceId })
      .from(projectsTable)
      .where(eq(projectsTable.id, projectId))
      .limit(1);
    const found = rows[0];
    if (!found) {
      throw new AppError(404, "PROJECT_NOT_FOUND", `Project #${projectId} was not found.`);
    }
    if (found.workspaceId !== workspaceId) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        `Project #${projectId} belongs to a different workspace.`,
      );
    }
  }

  async assertAiSystemInWorkspace(aiSystemId: number | undefined | null, workspaceId: number): Promise<void> {
    if (aiSystemId === undefined || aiSystemId === null) return;
    const rows = await this.db
      .select({ id: aiSystemsTable.id, workspaceId: aiSystemsTable.workspaceId })
      .from(aiSystemsTable)
      .where(eq(aiSystemsTable.id, aiSystemId))
      .limit(1);
    const found = rows[0];
    if (!found) {
      throw new AppError(404, "AI_SYSTEM_NOT_FOUND", `AI System #${aiSystemId} was not found.`);
    }
    if (found.workspaceId !== workspaceId) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        `AI System #${aiSystemId} belongs to a different workspace.`,
      );
    }
  }

  async assertDatasetInWorkspace(datasetId: number | undefined | null, workspaceId: number): Promise<void> {
    if (datasetId === undefined || datasetId === null) return;
    const rows = await this.db
      .select({ id: datasetsTable.id, workspaceId: datasetsTable.workspaceId })
      .from(datasetsTable)
      .where(eq(datasetsTable.id, datasetId))
      .limit(1);
    const found = rows[0];
    if (!found) {
      throw new AppError(404, "DATASET_NOT_FOUND", `Dataset #${datasetId} was not found.`);
    }
    if (found.workspaceId !== workspaceId) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        `Dataset #${datasetId} belongs to a different workspace.`,
      );
    }
  }
}
