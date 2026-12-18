import { desc, eq, isNull } from "drizzle-orm";
import { weightsTable, type AeceDatabase } from "@workspace/db";

export interface EthicalWeightsRecord {
  utilitarian: number;
  deontological: number;
  virtue: number;
  care: number;
  context: number;
}

export const DEFAULT_ETHICAL_WEIGHTS: EthicalWeightsRecord = {
  utilitarian: 0.25,
  deontological: 0.25,
  virtue: 0.2,
  care: 0.15,
  context: 0.15,
};

export class WeightsRepository {
  constructor(private readonly db: AeceDatabase) {}

  async getLatest(workspaceId?: number): Promise<EthicalWeightsRecord> {
    if (workspaceId !== undefined) {
      const wsRows = await this.db
        .select()
        .from(weightsTable)
        .where(eq(weightsTable.workspaceId, workspaceId))
        .orderBy(desc(weightsTable.id))
        .limit(1);

      if (wsRows[0]) {
        return {
          utilitarian: wsRows[0].utilitarian,
          deontological: wsRows[0].deontological,
          virtue: wsRows[0].virtue,
          care: wsRows[0].care,
          context: wsRows[0].context,
        };
      }
    }

    const globalRows = await this.db
      .select()
      .from(weightsTable)
      .where(isNull(weightsTable.workspaceId))
      .orderBy(desc(weightsTable.id))
      .limit(1);

    const fallbackRow = globalRows[0];
    if (!fallbackRow) {
      return { ...DEFAULT_ETHICAL_WEIGHTS };
    }

    return {
      utilitarian: fallbackRow.utilitarian,
      deontological: fallbackRow.deontological,
      virtue: fallbackRow.virtue,
      care: fallbackRow.care,
      context: fallbackRow.context,
    };
  }

  async save(
    weights: EthicalWeightsRecord,
    scope?: { workspaceId?: number | null; updatedByUserId?: number | null },
  ): Promise<EthicalWeightsRecord> {
    const [saved] = await this.db
      .insert(weightsTable)
      .values({
        workspaceId: scope?.workspaceId ?? null,
        updatedByUserId: scope?.updatedByUserId ?? null,
        utilitarian: weights.utilitarian,
        deontological: weights.deontological,
        virtue: weights.virtue,
        care: weights.care,
        context: weights.context,
      })
      .returning();

    return {
      utilitarian: saved.utilitarian,
      deontological: saved.deontological,
      virtue: saved.virtue,
      care: saved.care,
      context: saved.context,
    };
  }
}
