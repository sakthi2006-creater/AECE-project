import { and, desc, eq } from "drizzle-orm";
import { fairnessEvaluationsTable, type AeceDatabase } from "@workspace/db";

export interface FairnessGroupResultDto {
  group: string;
  eligibleCount: number;
  positiveCount: number;
  selectionRate: number | null;
  selectionRatePct: number | null;
  diffFromReference: number | null;
  ratioToReference: number | null;
  smallSample: boolean;
  unreliableSample: boolean;
}

export interface IntersectionalCellDto {
  label: string;
  eligibleCount: number;
  positiveCount: number;
  ratePct: number | null;
}

export interface IntersectionalBreakdownDto {
  secondaryColumn: string;
  sufficientData: boolean;
  minCellCount: number;
  cells: IntersectionalCellDto[];
}

export interface FairnessEvaluationDto {
  id: number;
  workspaceId: number;
  datasetId: number | null;
  datasetName: string;
  evaluationName: string;
  protectedAttribute: string;
  positiveOutcomeLabel: string;
  referenceGroup: string;
  comparisonConvention: string;
  totalRows: number;
  evaluatedRows: number;
  excludedMissingGroupRows: number;
  excludedMissingOutcomeRows: number;
  excludedInvalidOutcomeRows: number;
  groupResults: FairnessGroupResultDto[];
  intersectional: IntersectionalBreakdownDto | null;
  demographicParityDifference: number | null;
  disparateImpactRatio: number | null;
  hasSmallSampleWarning: boolean;
  methodologyVersion: string;
  scopeLimitations: string[];
  evaluatorUserId: number;
  evaluatorName: string;
  createdAt: string;
}

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapEvaluationRow(row: typeof fairnessEvaluationsTable.$inferSelect): FairnessEvaluationDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    datasetId: row.datasetId,
    datasetName: row.datasetName,
    evaluationName: row.evaluationName,
    protectedAttribute: row.protectedAttribute,
    positiveOutcomeLabel: row.positiveOutcomeLabel,
    referenceGroup: row.referenceGroup,
    comparisonConvention: row.comparisonConvention,
    totalRows: row.totalRows,
    evaluatedRows: row.evaluatedRows,
    excludedMissingGroupRows: row.excludedMissingGroupRows,
    excludedMissingOutcomeRows: row.excludedMissingOutcomeRows,
    excludedInvalidOutcomeRows: row.excludedInvalidOutcomeRows ?? 0,
    groupResults: safeJson<FairnessGroupResultDto[]>(row.groupResultsJson, []),
    intersectional: row.intersectionalJson
      ? safeJson<IntersectionalBreakdownDto | null>(row.intersectionalJson, null)
      : null,
    demographicParityDifference: row.demographicParityDifference,
    disparateImpactRatio: row.disparateImpactRatio,
    hasSmallSampleWarning: Boolean(row.hasSmallSampleWarning),
    methodologyVersion: row.methodologyVersion,
    scopeLimitations: safeJson<string[]>(row.scopeLimitationsJson, []),
    evaluatorUserId: row.evaluatorUserId,
    evaluatorName: row.evaluatorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export class FairnessRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listByWorkspace(workspaceId: number): Promise<FairnessEvaluationDto[]> {
    const rows = await this.db
      .select()
      .from(fairnessEvaluationsTable)
      .where(eq(fairnessEvaluationsTable.workspaceId, workspaceId))
      .orderBy(desc(fairnessEvaluationsTable.createdAt), desc(fairnessEvaluationsTable.id));
    return rows.map(mapEvaluationRow);
  }

  async getByIdInWorkspace(id: number, workspaceId: number): Promise<FairnessEvaluationDto | null> {
    const rows = await this.db
      .select()
      .from(fairnessEvaluationsTable)
      .where(
        and(
          eq(fairnessEvaluationsTable.id, id),
          eq(fairnessEvaluationsTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    return rows[0] ? mapEvaluationRow(rows[0]) : null;
  }

  async create(params: {
    workspaceId: number;
    datasetId?: number | null;
    datasetName: string;
    evaluationName: string;
    protectedAttribute: string;
    positiveOutcomeLabel: string;
    referenceGroup: string;
    comparisonConvention: string;
    totalRows: number;
    evaluatedRows: number;
    excludedMissingGroupRows: number;
    excludedMissingOutcomeRows: number;
    excludedInvalidOutcomeRows?: number;
    groupResults: FairnessGroupResultDto[];
    intersectional?: IntersectionalBreakdownDto | null;
    demographicParityDifference: number | null;
    disparateImpactRatio: number | null;
    hasSmallSampleWarning: boolean;
    methodologyVersion: string;
    scopeLimitations: string[];
    evaluatorUserId: number;
    evaluatorName: string;
  }): Promise<FairnessEvaluationDto> {
    const [created] = await this.db
      .insert(fairnessEvaluationsTable)
      .values({
        workspaceId: params.workspaceId,
        datasetId: params.datasetId ?? null,
        datasetName: params.datasetName,
        evaluationName: params.evaluationName,
        protectedAttribute: params.protectedAttribute,
        positiveOutcomeLabel: params.positiveOutcomeLabel,
        referenceGroup: params.referenceGroup,
        comparisonConvention: params.comparisonConvention,
        totalRows: params.totalRows,
        evaluatedRows: params.evaluatedRows,
        excludedMissingGroupRows: params.excludedMissingGroupRows,
        excludedMissingOutcomeRows: params.excludedMissingOutcomeRows,
        excludedInvalidOutcomeRows: params.excludedInvalidOutcomeRows ?? 0,
        groupResultsJson: JSON.stringify(params.groupResults),
        intersectionalJson: params.intersectional ? JSON.stringify(params.intersectional) : null,
        demographicParityDifference: params.demographicParityDifference,
        disparateImpactRatio: params.disparateImpactRatio,
        hasSmallSampleWarning: params.hasSmallSampleWarning,
        methodologyVersion: params.methodologyVersion,
        scopeLimitationsJson: JSON.stringify(params.scopeLimitations),
        evaluatorUserId: params.evaluatorUserId,
        evaluatorName: params.evaluatorName,
      })
      .returning();

    return mapEvaluationRow(created);
  }

  async deleteInWorkspace(id: number, workspaceId: number): Promise<FairnessEvaluationDto | null> {
    const existing = await this.getByIdInWorkspace(id, workspaceId);
    if (!existing) return null;
    await this.db
      .delete(fairnessEvaluationsTable)
      .where(
        and(
          eq(fairnessEvaluationsTable.id, id),
          eq(fairnessEvaluationsTable.workspaceId, workspaceId),
        ),
      );
    return existing;
  }
}
