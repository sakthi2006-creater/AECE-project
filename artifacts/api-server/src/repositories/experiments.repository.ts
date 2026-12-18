import { and, desc, eq } from "drizzle-orm";
import {
  experimentCasesTable,
  experimentResultsTable,
  experimentRunsTable,
  researchExperimentsTable,
  type AeceDatabase,
} from "@workspace/db";
import type { CognitionAnalysisInput, FrameworkId } from "../services/cognition-engine.js";
import type {
  ExperimentVariationSpec,
  ResearchExperimentConfig,
  ResearchExperimentExecutionResult,
} from "../services/research-engine.js";

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface ResearchExperimentDto {
  id: number;
  workspaceId: number;
  projectId: number | null;
  name: string;
  researchQuestion: string;
  hypothesis: string;
  baselineScenario: CognitionAnalysisInput;
  selectedFrameworks: FrameworkId[];
  controlledVariables: string[];
  variations: ExperimentVariationSpec[];
  evaluationConfig: { includeDefaultWeightSensitivity?: boolean };
  expectedObservations: string | null;
  methodologyNotes: string;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

function mapExperimentRow(
  row: typeof researchExperimentsTable.$inferSelect,
): ResearchExperimentDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    name: row.name,
    researchQuestion: row.researchQuestion,
    hypothesis: row.hypothesis,
    baselineScenario: safeJson<CognitionAnalysisInput>(row.baselineScenarioJson, {
      mode: "ai",
      title: row.name,
      description: "",
      stakeholders: [],
      evidence: [],
      alternatives: [],
    }),
    selectedFrameworks: safeJson<FrameworkId[]>(row.selectedFrameworksJson, [
      "utilitarian",
      "deontological",
      "virtue",
      "care",
      "context",
    ]),
    controlledVariables: safeJson<string[]>(row.controlledVariablesJson, []),
    variations: safeJson<ExperimentVariationSpec[]>(row.variationsJson, []),
    evaluationConfig: safeJson(row.evaluationConfigJson, {}),
    expectedObservations: row.expectedObservations,
    methodologyNotes: row.methodologyNotes,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ExperimentsRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listByWorkspace(workspaceId: number): Promise<ResearchExperimentDto[]> {
    const rows = await this.db
      .select()
      .from(researchExperimentsTable)
      .where(eq(researchExperimentsTable.workspaceId, workspaceId))
      .orderBy(desc(researchExperimentsTable.updatedAt), desc(researchExperimentsTable.id));
    return rows.map(mapExperimentRow);
  }

  async getByIdInWorkspace(id: number, workspaceId: number): Promise<ResearchExperimentDto | null> {
    const rows = await this.db
      .select()
      .from(researchExperimentsTable)
      .where(
        and(
          eq(researchExperimentsTable.id, id),
          eq(researchExperimentsTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    return rows[0] ? mapExperimentRow(rows[0]) : null;
  }

  async create(params: {
    workspaceId: number;
    projectId?: number | null;
    userId: number;
    config: ResearchExperimentConfig;
    expectedObservations?: string | null;
  }): Promise<ResearchExperimentDto> {
    const now = new Date();
    const [created] = await this.db
      .insert(researchExperimentsTable)
      .values({
        workspaceId: params.workspaceId,
        projectId: params.projectId ?? null,
        name: params.config.name,
        researchQuestion: params.config.researchQuestion,
        hypothesis: params.config.hypothesis,
        baselineScenarioJson: JSON.stringify(params.config.baselineScenario),
        selectedFrameworksJson: JSON.stringify(params.config.selectedFrameworks),
        controlledVariablesJson: JSON.stringify(params.config.controlledVariables),
        variationsJson: JSON.stringify(params.config.variations),
        evaluationConfigJson: JSON.stringify({
          includeDefaultWeightSensitivity: params.config.includeDefaultWeightSensitivity ?? true,
        }),
        expectedObservations: params.expectedObservations ?? null,
        methodologyNotes: params.config.methodologyNotes,
        createdByUserId: params.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapExperimentRow(created);
  }

  async updateInWorkspace(params: {
    id: number;
    workspaceId: number;
    name?: string;
    researchQuestion?: string;
    hypothesis?: string;
    expectedObservations?: string | null;
    methodologyNotes?: string;
    variations?: ExperimentVariationSpec[];
  }): Promise<ResearchExperimentDto | null> {
    const existing = await this.getByIdInWorkspace(params.id, params.workspaceId);
    if (!existing) return null;

    const [updated] = await this.db
      .update(researchExperimentsTable)
      .set({
        name: params.name ?? existing.name,
        researchQuestion: params.researchQuestion ?? existing.researchQuestion,
        hypothesis: params.hypothesis ?? existing.hypothesis,
        expectedObservations:
          params.expectedObservations !== undefined
            ? params.expectedObservations
            : existing.expectedObservations,
        methodologyNotes: params.methodologyNotes ?? existing.methodologyNotes,
        variationsJson: params.variations
          ? JSON.stringify(params.variations)
          : JSON.stringify(existing.variations),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(researchExperimentsTable.id, params.id),
          eq(researchExperimentsTable.workspaceId, params.workspaceId),
        ),
      )
      .returning();

    return updated ? mapExperimentRow(updated) : null;
  }

  async saveExecutionRun(params: {
    workspaceId: number;
    experimentId: number;
    userId: number;
    inputSnapshot: unknown;
    execution: ResearchExperimentExecutionResult;
  }) {
    const started = new Date(params.execution.executedAt);
    const completed = new Date();

    return this.db.transaction((tx) => {
      const [run] = tx
        .insert(experimentRunsTable)
        .values({
          workspaceId: params.workspaceId,
          experimentId: params.experimentId,
          engineVersion: params.execution.engineVersion,
          methodologyVersion: params.execution.methodologyVersion,
          status: "completed",
          inputSnapshotJson: JSON.stringify(params.inputSnapshot),
          repeatabilityHash: params.execution.repeatabilityHash,
          summaryJson: JSON.stringify(params.execution.summary),
          initiatedByUserId: params.userId,
          startedAt: started,
          completedAt: completed,
        })
        .returning()
        .all();

      for (const c of params.execution.cases) {
        const [savedCase] = tx
          .insert(experimentCasesTable)
          .values({
            runId: run.id,
            workspaceId: params.workspaceId,
            caseKey: c.caseKey,
            caseKind: c.caseKind,
            caseLabel: c.caseLabel,
            inputJson: JSON.stringify(c.input),
            weightsJson: JSON.stringify(c.weights),
            createdAt: completed,
          })
          .returning()
          .all();

        tx.insert(experimentResultsTable)
          .values({
            runId: run.id,
            caseId: savedCase.id,
            workspaceId: params.workspaceId,
            verdict: c.verdict,
            compositeScore: c.compositeScore,
            conflictSpread: c.conflictSpread,
            evidenceCoveragePct: c.evidenceCoveragePct,
            confidenceLevel: c.confidenceLevel,
            requiresHumanReview: c.requiresHumanReview,
            frameworkOutcomesJson: JSON.stringify(c.frameworkOutcomes),
            missingEvidenceJson: JSON.stringify(c.missingEvidence),
            uncertaintyNote: c.uncertaintyNote,
            baselineDeltaJson: JSON.stringify(c.baselineDelta),
            createdAt: completed,
          })
          .run();
      }

      return run;
    });
  }

  async listRuns(experimentId: number, workspaceId: number) {
    const runs = await this.db
      .select()
      .from(experimentRunsTable)
      .where(
        and(
          eq(experimentRunsTable.experimentId, experimentId),
          eq(experimentRunsTable.workspaceId, workspaceId),
        ),
      )
      .orderBy(desc(experimentRunsTable.completedAt), desc(experimentRunsTable.id));

    return runs.map((r) => ({
      id: r.id,
      experimentId: r.experimentId,
      engineVersion: r.engineVersion,
      methodologyVersion: r.methodologyVersion,
      status: r.status,
      repeatabilityHash: r.repeatabilityHash,
      summary: safeJson(r.summaryJson, {}),
      initiatedByUserId: r.initiatedByUserId,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt.toISOString(),
    }));
  }

  async getRunResults(experimentId: number, workspaceId: number) {
    const runs = await this.listRuns(experimentId, workspaceId);
    const withResults = await Promise.all(
      runs.map(async (run) => {
        const [cases, results] = await Promise.all([
          this.db
            .select()
            .from(experimentCasesTable)
            .where(eq(experimentCasesTable.runId, run.id)),
          this.db
            .select()
            .from(experimentResultsTable)
            .where(eq(experimentResultsTable.runId, run.id)),
        ]);

        const merged = results.map((res) => {
          const matchedCase = cases.find((c) => c.id === res.caseId);
          return {
            id: res.id,
            caseId: res.caseId,
            caseKey: matchedCase?.caseKey ?? `case-${res.caseId}`,
            caseKind: matchedCase?.caseKind ?? "baseline",
            caseLabel: matchedCase?.caseLabel ?? "Case",
            weights: matchedCase ? safeJson(matchedCase.weightsJson, {}) : {},
            verdict: res.verdict,
            compositeScore: res.compositeScore,
            conflictSpread: res.conflictSpread,
            evidenceCoveragePct: res.evidenceCoveragePct,
            confidenceLevel: res.confidenceLevel,
            requiresHumanReview: Boolean(res.requiresHumanReview),
            frameworkOutcomes: safeJson(res.frameworkOutcomesJson, []),
            missingEvidence: safeJson<string[]>(res.missingEvidenceJson, []),
            uncertaintyNote: res.uncertaintyNote,
            baselineDelta: safeJson(res.baselineDeltaJson, {}),
          };
        });

        return { ...run, cases: merged };
      }),
    );

    return withResults;
  }
}
