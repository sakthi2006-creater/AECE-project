import { and, desc, eq } from "drizzle-orm";
import {
  simulationResultsTable,
  simulationRunEventsTable,
  simulationRunsTable,
  simulationScenariosTable,
  type AeceDatabase,
} from "@workspace/db";
import type { FrameworkId } from "../services/cognition-engine.js";
import type {
  PerspectiveRoleId,
  SimulationExecutionResult,
  SimulationScenarioConfig,
  SimulationVariationSpec,
} from "../services/simulation-engine.js";

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface SimulationScenarioDto {
  id: number;
  workspaceId: number;
  aiSystemId: number | null;
  name: string;
  description: string;
  decisionContext: string;
  stakeholders: string[];
  evidence: string[];
  selectedFrameworks: FrameworkId[];
  assumptions: string[];
  perspectives: PerspectiveRoleId[];
  variations: SimulationVariationSpec[];
  executionConfig: {
    mode: "human" | "ai";
    decisionOwner?: string;
    benefits?: string;
    potentialHarms?: string;
    safeguards?: string;
  };
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

function mapScenarioRow(row: typeof simulationScenariosTable.$inferSelect): SimulationScenarioDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    aiSystemId: row.aiSystemId,
    name: row.name,
    description: row.description,
    decisionContext: row.decisionContext,
    stakeholders: safeJson<string[]>(row.stakeholdersJson, []),
    evidence: safeJson<string[]>(row.evidenceJson, []),
    selectedFrameworks: safeJson<FrameworkId[]>(row.selectedFrameworksJson, [
      "utilitarian",
      "deontological",
      "virtue",
      "care",
      "context",
    ]),
    assumptions: safeJson<string[]>(row.assumptionsJson, []),
    perspectives: safeJson<PerspectiveRoleId[]>(row.perspectivesJson, [
      "decision-maker",
      "rights-reviewer",
      "risk-assessor",
    ]),
    variations: safeJson<SimulationVariationSpec[]>(row.variationsJson, []),
    executionConfig: safeJson(row.executionConfigJson, { mode: "ai" as const }),
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class SimulationsRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listScenarios(workspaceId: number): Promise<SimulationScenarioDto[]> {
    const rows = await this.db
      .select()
      .from(simulationScenariosTable)
      .where(eq(simulationScenariosTable.workspaceId, workspaceId))
      .orderBy(desc(simulationScenariosTable.updatedAt), desc(simulationScenariosTable.id));
    return rows.map(mapScenarioRow);
  }

  async getScenarioById(id: number, workspaceId: number): Promise<SimulationScenarioDto | null> {
    const rows = await this.db
      .select()
      .from(simulationScenariosTable)
      .where(
        and(
          eq(simulationScenariosTable.id, id),
          eq(simulationScenariosTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    return rows[0] ? mapScenarioRow(rows[0]) : null;
  }

  async createScenario(params: {
    workspaceId: number;
    userId: number;
    aiSystemId?: number | null;
    config: SimulationScenarioConfig;
  }): Promise<SimulationScenarioDto> {
    const now = new Date();
    const [created] = await this.db
      .insert(simulationScenariosTable)
      .values({
        workspaceId: params.workspaceId,
        aiSystemId: params.aiSystemId ?? null,
        name: params.config.name,
        description: params.config.description,
        decisionContext: params.config.decisionContext,
        stakeholdersJson: JSON.stringify(params.config.stakeholders),
        evidenceJson: JSON.stringify(params.config.evidence),
        selectedFrameworksJson: JSON.stringify(params.config.selectedFrameworks),
        assumptionsJson: JSON.stringify(params.config.assumptions),
        perspectivesJson: JSON.stringify(params.config.perspectives),
        variationsJson: JSON.stringify(params.config.variations),
        executionConfigJson: JSON.stringify({
          mode: params.config.mode,
          decisionOwner: params.config.decisionOwner,
          benefits: params.config.benefits,
          potentialHarms: params.config.potentialHarms,
          safeguards: params.config.safeguards,
        }),
        createdByUserId: params.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return mapScenarioRow(created);
  }

  async saveExecutionRun(params: {
    workspaceId: number;
    scenarioId: number;
    userId: number;
    inputSnapshot: unknown;
    execution: SimulationExecutionResult;
  }) {
    const started = new Date(params.execution.executedAt);
    const completed = new Date();

    return this.db.transaction(async (tx) => {
      const [run] = await tx
        .insert(simulationRunsTable)
        .values({
          workspaceId: params.workspaceId,
          scenarioId: params.scenarioId,
          engineVersion: params.execution.engineVersion,
          status: "completed",
          inputSnapshotJson: JSON.stringify(params.inputSnapshot),
          initiatedByUserId: params.userId,
          startedAt: started,
          completedAt: completed,
        })
        .returning();

      if (params.execution.events.length > 0) {
        await tx.insert(simulationRunEventsTable).values(
          params.execution.events.map((ev) => ({
            runId: run.id,
            workspaceId: params.workspaceId,
            stepOrder: ev.stepOrder,
            stageName: ev.stageName,
            status: ev.status,
            detail: ev.detail,
            createdAt: completed,
          })),
        );
      }

      if (params.execution.variants.length > 0) {
        await tx.insert(simulationResultsTable).values(
          params.execution.variants.map((variant) => ({
            runId: run.id,
            workspaceId: params.workspaceId,
            variantKey: variant.variantKey,
            variantLabel: variant.variantLabel,
            verdict: variant.verdict,
            compositeScore: variant.compositeScore,
            conflictSpread: variant.conflictSpread,
            frameworkResultsJson: JSON.stringify(variant.frameworkResults),
            perspectivesJson: JSON.stringify(variant.perspectives),
            outcomeDiffJson: JSON.stringify(variant.outcomeDiff),
            warningsJson: JSON.stringify(variant.warnings),
            limitationsJson: JSON.stringify(variant.limitations),
            createdAt: completed,
          })),
        );
      }

      return run;
    });
  }

  async getScenarioResults(scenarioId: number, workspaceId: number) {
    const runs = await this.db
      .select()
      .from(simulationRunsTable)
      .where(
        and(
          eq(simulationRunsTable.scenarioId, scenarioId),
          eq(simulationRunsTable.workspaceId, workspaceId),
        ),
      )
      .orderBy(desc(simulationRunsTable.completedAt), desc(simulationRunsTable.id));

    const enriched = await Promise.all(
      runs.map(async (run) => {
        const [results, events] = await Promise.all([
          this.db
            .select()
            .from(simulationResultsTable)
            .where(eq(simulationResultsTable.runId, run.id)),
          this.db
            .select()
            .from(simulationRunEventsTable)
            .where(eq(simulationRunEventsTable.runId, run.id)),
        ]);

        return {
          id: run.id,
          scenarioId: run.scenarioId,
          engineVersion: run.engineVersion,
          status: run.status,
          initiatedByUserId: run.initiatedByUserId,
          startedAt: run.startedAt.toISOString(),
          completedAt: run.completedAt.toISOString(),
          events: events.map((e) => ({
            id: e.id,
            stepOrder: e.stepOrder,
            stageName: e.stageName,
            status: e.status,
            detail: e.detail,
          })),
          results: results.map((r) => ({
            id: r.id,
            variantKey: r.variantKey,
            variantLabel: r.variantLabel,
            verdict: r.verdict,
            compositeScore: r.compositeScore,
            conflictSpread: r.conflictSpread,
            frameworkResults: safeJson(r.frameworkResultsJson, []),
            perspectives: safeJson(r.perspectivesJson, []),
            outcomeDiff: safeJson(r.outcomeDiffJson, {}),
            warnings: safeJson<string[]>(r.warningsJson, []),
            limitations: safeJson<string[]>(r.limitationsJson, []),
          })),
        };
      }),
    );

    return enriched;
  }
}
