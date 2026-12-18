import { and, desc, eq } from "drizzle-orm";
import {
  alternativesTable,
  analysesTable,
  analysisReviewsTable,
  analysisRunsTable,
  evidenceTable,
  frameworkScoresTable,
  recommendationsTable,
  stakeholdersTable,
  type AeceDatabase,
} from "@workspace/db";
import type {
  CognitionAnalysisInput,
  CognitionEvaluationOutput,
} from "../services/cognition-engine.js";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class CognitionRepository {
  constructor(private readonly db: AeceDatabase) {}

  async saveAnalysis(params: {
    workspaceId: number;
    projectId?: number | null;
    aiSystemId?: number | null;
    userId: number;
    input: CognitionAnalysisInput;
    output: CognitionEvaluationOutput;
    optionalLocalAiNote?: string | null;
    runInfo: {
      provider: string;
      modelIdentifier: string | null;
      durationMs: number;
      status: string;
      errorMessage?: string | null;
    };
  }) {
    return this.db.transaction((tx) => {
      const [analysis] = tx
        .insert(analysesTable)
        .values({
          workspaceId: params.workspaceId,
          projectId: params.projectId ?? null,
          aiSystemId: params.aiSystemId ?? null,
          mode: params.input.mode,
          title: params.input.title,
          description: params.input.description,
          context: params.input.context ?? null,
          decisionOwner: params.input.decisionOwner ?? null,
          decisionType: params.input.decisionType ?? null,
          intendedOutcomes: params.input.intendedOutcomes ?? null,
          benefits: params.input.benefits ?? null,
          potentialHarms: params.input.potentialHarms ?? null,
          safeguards: params.input.safeguards ?? null,
          additionalContext: params.input.additionalContext ?? null,
          status: params.output.status,
          verdict: params.output.verdict,
          compositeScore: params.output.compositeScore,
          evaluationMethod: params.output.evaluationMethod,
          assessmentVersion: params.output.assessmentVersion,
          confidenceLevel: params.output.confidenceLevel,
          uncertaintyNotes: params.output.uncertaintyNotes,
          requiresHumanReview: params.output.requiresHumanReview,
          criticalAlertsJson: JSON.stringify(params.output.criticalAlerts),
          unresolvedConflictsJson: JSON.stringify(params.output.unresolvedConflicts),
          conflictSpread: params.output.conflictSpread,
          scoringMethodNote: params.output.scoringMethodNote,
          optionalLocalAiNote: params.optionalLocalAiNote ?? null,
          reviewStatus: "PENDING",
          createdByUserId: params.userId,
        })
        .returning()
        .all();

      tx.insert(analysisRunsTable)
        .values({
          analysisId: analysis.id,
          provider: params.runInfo.provider,
          modelIdentifier: params.runInfo.modelIdentifier,
          evaluationMethod: params.output.evaluationMethod,
          durationMs: params.runInfo.durationMs,
          status: params.runInfo.status,
          errorMessage: params.runInfo.errorMessage ?? null,
        })
        .run();

      for (const fw of params.output.frameworks) {
        tx.insert(frameworkScoresTable)
          .values({
            analysisId: analysis.id,
            framework: fw.framework,
            outcome: fw.outcome,
            score: fw.score,
            weightApplied: fw.weightApplied,
            reasoning: fw.reasoning,
            principlesJson: JSON.stringify(fw.principles),
            supportingEvidenceJson: JSON.stringify(fw.supportingEvidence),
            contradictingEvidenceJson: JSON.stringify(fw.contradictingEvidence),
            assumptionsJson: JSON.stringify(fw.assumptions),
            stakeholderImpactsJson: JSON.stringify(fw.stakeholderImpacts),
            benefitsJson: JSON.stringify(fw.potentialBenefits),
            harmsJson: JSON.stringify(fw.potentialHarms),
            concernsJson: JSON.stringify(fw.ethicalConcerns),
            missingEvidenceJson: JSON.stringify(fw.missingEvidence),
            recommendationsJson: JSON.stringify(fw.recommendations),
            uncertaintyNote: fw.uncertaintyNote,
            rulesAppliedJson: JSON.stringify(fw.rulesApplied),
          })
          .run();
      }

      for (const sh of params.output.stakeholders) {
        tx.insert(stakeholdersTable)
          .values({
            analysisId: analysis.id,
            name: sh.name,
            groupType: sh.groupType,
            impactSummary: sh.impactSummary,
            vulnerabilityNote: sh.vulnerabilityNote,
          })
          .run();
      }

      for (const ev of params.output.evidenceRecords) {
        tx.insert(evidenceTable)
          .values({
            analysisId: analysis.id,
            kind: ev.kind,
            summary: ev.summary,
            sourceRef: ev.sourceRef,
          })
          .run();
      }

      for (const alt of params.output.alternatives) {
        tx.insert(alternativesTable)
          .values({
            analysisId: analysis.id,
            title: alt.title,
            rationale: alt.rationale,
            tradeoffs: alt.tradeoffs,
          })
          .run();
      }

      for (const rec of params.output.recommendations) {
        tx.insert(recommendationsTable)
          .values({
            analysisId: analysis.id,
            priority: rec.priority,
            action: rec.action,
            rationale: rec.rationale,
          })
          .run();
      }

      return analysis;
    });
  }

  async listByWorkspace(workspaceId: number, limit = 50, offset = 0) {
    const rows = await this.db
      .select()
      .from(analysesTable)
      .where(eq(analysesTable.workspaceId, workspaceId))
      .orderBy(desc(analysesTable.createdAt), desc(analysesTable.id))
      .limit(limit)
      .offset(offset);

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspaceId,
      projectId: r.projectId,
      aiSystemId: r.aiSystemId,
      mode: r.mode,
      title: r.title,
      description: r.description,
      status: r.status,
      verdict: r.verdict,
      compositeScore: r.compositeScore,
      evaluationMethod: r.evaluationMethod,
      assessmentVersion: r.assessmentVersion,
      confidenceLevel: r.confidenceLevel,
      requiresHumanReview: r.requiresHumanReview,
      reviewStatus: r.reviewStatus ?? "PENDING",
      reviewedVerdict: r.reviewedVerdict ?? null,
      reviewReason: r.reviewReason ?? null,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      criticalAlerts: safeParseJson<string[]>(r.criticalAlertsJson, []),
      unresolvedConflicts: safeParseJson<string[]>(r.unresolvedConflictsJson, []),
      conflictSpread: r.conflictSpread ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getByIdInWorkspace(analysisId: number, workspaceId: number) {
    const rows = await this.db
      .select()
      .from(analysesTable)
      .where(
        and(eq(analysesTable.id, analysisId), eq(analysesTable.workspaceId, workspaceId)),
      )
      .limit(1);

    const analysis = rows[0];
    if (!analysis) return null;

    const [frameworks, stakeholders, evidence, alternatives, recommendations, runs, reviews] =
      await Promise.all([
        this.db
          .select()
          .from(frameworkScoresTable)
          .where(eq(frameworkScoresTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(stakeholdersTable)
          .where(eq(stakeholdersTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(evidenceTable)
          .where(eq(evidenceTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(alternativesTable)
          .where(eq(alternativesTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(recommendationsTable)
          .where(eq(recommendationsTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(analysisRunsTable)
          .where(eq(analysisRunsTable.analysisId, analysis.id)),
        this.db
          .select()
          .from(analysisReviewsTable)
          .where(eq(analysisReviewsTable.analysisId, analysis.id))
          .orderBy(desc(analysisReviewsTable.createdAt), desc(analysisReviewsTable.id)),
      ]);

    return {
      ...analysis,
      createdAt: analysis.createdAt.toISOString(),
      reviewedAt: analysis.reviewedAt ? analysis.reviewedAt.toISOString() : null,
      criticalAlerts: safeParseJson<string[]>(analysis.criticalAlertsJson, []),
      unresolvedConflicts: safeParseJson<string[]>(analysis.unresolvedConflictsJson, []),
      conflictSpread: analysis.conflictSpread ?? null,
      scoringMethodNote: analysis.scoringMethodNote ?? null,
      optionalLocalAiNote: analysis.optionalLocalAiNote ?? null,
      frameworks: frameworks.map((f) => ({
        framework: f.framework,
        outcome: f.outcome ?? "SUPPORTS",
        score: f.score,
        weightApplied: f.weightApplied,
        reasoning: f.reasoning ?? "",
        principles: safeParseJson<string[]>(f.principlesJson, []),
        supportingEvidence: safeParseJson<string[]>(f.supportingEvidenceJson, []),
        contradictingEvidence: safeParseJson<string[]>(f.contradictingEvidenceJson, []),
        assumptions: safeParseJson<string[]>(f.assumptionsJson, []),
        stakeholderImpacts: safeParseJson<string[]>(f.stakeholderImpactsJson, []),
        benefits: safeParseJson<string[]>(f.benefitsJson, []),
        harms: safeParseJson<string[]>(f.harmsJson, []),
        concerns: safeParseJson<string[]>(f.concernsJson, []),
        missingEvidence: safeParseJson<string[]>(f.missingEvidenceJson, []),
        recommendations: safeParseJson<string[]>(f.recommendationsJson, []),
        uncertaintyNote: f.uncertaintyNote,
        rulesApplied: safeParseJson<string[]>(f.rulesAppliedJson, []),
      })),
      stakeholders,
      evidence,
      alternatives,
      recommendations,
      runs: runs.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      reviews: reviews.map((rev) => ({ ...rev, createdAt: rev.createdAt.toISOString() })),
    };
  }

  async addReviewInWorkspace(params: {
    analysisId: number;
    workspaceId: number;
    reviewerUserId: number;
    reviewerName: string;
    stance: "approve" | "reject" | "conditional";
    verdict?: string | null;
    reason: string;
  }) {
    return this.db.transaction((tx) => {
      const found = tx
        .select()
        .from(analysesTable)
        .where(
          and(
            eq(analysesTable.id, params.analysisId),
            eq(analysesTable.workspaceId, params.workspaceId),
          ),
        )
        .limit(1)
        .all();

      const existing = found[0];
      if (!existing) return null;

      const now = new Date();
      const [review] = tx
        .insert(analysisReviewsTable)
        .values({
          analysisId: params.analysisId,
          workspaceId: params.workspaceId,
          reviewerUserId: params.reviewerUserId,
          reviewerName: params.reviewerName,
          stance: params.stance,
          verdict: params.verdict ?? null,
          reason: params.reason.trim(),
          createdAt: now,
        })
        .returning()
        .all();

      const nextReviewStatus =
        params.verdict && params.verdict !== existing.verdict ? "OVERRIDDEN" : "REVIEWED";

      tx.update(analysesTable)
        .set({
          reviewStatus: nextReviewStatus,
          reviewedVerdict: params.verdict ?? existing.reviewedVerdict ?? existing.verdict,
          reviewReason: params.reason.trim(),
          reviewedByUserId: params.reviewerUserId,
          reviewedAt: now,
        })
        .where(eq(analysesTable.id, params.analysisId))
        .run();

      return {
        review: { ...review, createdAt: review.createdAt.toISOString() },
        previousVerdict: existing.verdict,
        nextReviewStatus,
      };
    });
  }
}
