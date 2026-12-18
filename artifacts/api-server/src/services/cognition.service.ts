import type { AIProviderRegistry } from "../providers/ai/registry.js";
import type { WeightsRepository } from "../repositories/weights.repository.js";
import type { CognitionRepository } from "../repositories/cognition.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";
import { AppError } from "../middlewares/errorHandler.js";
import {
  evaluateCognitionDeterministic,
  type CognitionAnalysisInput,
} from "./cognition-engine.js";

export class CognitionService {
  constructor(
    private readonly cognitionRepo: CognitionRepository,
    private readonly weightsRepo: WeightsRepository,
    private readonly aiRegistry: AIProviderRegistry,
    private readonly auditRepo: AuditRepository,
  ) {}

  async runAnalysis(params: {
    workspaceId: number;
    userId: number;
    projectId?: number | null;
    aiSystemId?: number | null;
    input: CognitionAnalysisInput;
  }) {
    const started = Date.now();
    const weights = await this.weightsRepo.getLatest(params.workspaceId);
    const deterministic = evaluateCognitionDeterministic(params.input, weights);

    // Optional local-first AI assistance check (never overrides deterministic rule-based scores or invents evidence)
    const aiStatus = await this.aiRegistry.getStatus();
    let providerUsed = aiStatus.provider;
    let modelIdentifier: string | null = aiStatus.available
      ? (aiStatus.configuredModel ?? null)
      : null;
    let optionalNote: string | null = null;
    let runError: string | null = aiStatus.available ? null : aiStatus.reason;

    if (aiStatus.available && aiStatus.locality === "local") {
      const provider = this.aiRegistry.getActiveProvider();
      if (provider) {
        try {
          const llmRes = await provider.generate({
            systemPrompt:
              "You are an ethical decision-support assistant. Provide a 2-sentence reflection on stakeholder risks without inventing facts.",
            prompt: `Title: ${params.input.title}\nDescription: ${params.input.description}`,
            temperature: 0.2,
          });
          optionalNote = llmRes.content.trim() || null;
          modelIdentifier = llmRes.model;
          providerUsed = llmRes.provider;
        } catch (err) {
          runError = err instanceof Error ? err.message : "Local LLM call failed";
        }
      }
    }

    const saved = await this.cognitionRepo.saveAnalysis({
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      aiSystemId: params.aiSystemId,
      userId: params.userId,
      input: params.input,
      output: deterministic,
      optionalLocalAiNote: optionalNote,
      runInfo: {
        provider: providerUsed,
        modelIdentifier,
        durationMs: Date.now() - started,
        status: "completed",
        errorMessage: runError,
      },
    });

    await this.auditRepo.append({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      eventType: "ANALYSIS_CREATED",
      resourceType: "analysis",
      resourceId: String(saved.id),
      actionSummary: `Evaluated "${params.input.title}" (${deterministic.verdict}, score ${deterministic.compositeScore})`,
      metadata: {
        mode: params.input.mode,
        evaluationMethod: deterministic.evaluationMethod,
        requiresHumanReview: deterministic.requiresHumanReview,
      },
    });

    const full = await this.cognitionRepo.getByIdInWorkspace(saved.id, params.workspaceId);
    return {
      ...full,
      frameworkDetails: deterministic.frameworks,
    };
  }

  async listAnalyses(workspaceId: number, limit: number, offset: number) {
    return this.cognitionRepo.listByWorkspace(workspaceId, limit, offset);
  }

  async getAnalysis(analysisId: number, workspaceId: number) {
    const found = await this.cognitionRepo.getByIdInWorkspace(analysisId, workspaceId);
    if (!found) {
      throw new AppError(404, "ANALYSIS_NOT_FOUND", `Analysis #${analysisId} was not found.`);
    }
    return found;
  }

  async reviewAnalysis(params: {
    analysisId: number;
    workspaceId: number;
    reviewerUserId: number;
    reviewerName: string;
    actorRole: string;
    stance: "approve" | "reject" | "conditional";
    verdict?: "APPROVED" | "CONDITIONAL" | "FLAGGED" | "BLOCKED";
    reason: string;
  }) {
    const outcome = await this.cognitionRepo.addReviewInWorkspace(params);
    if (!outcome) {
      throw new AppError(
        404,
        "ANALYSIS_NOT_FOUND",
        `Analysis #${params.analysisId} was not found.`,
      );
    }

    const isOverride = outcome.nextReviewStatus === "OVERRIDDEN";
    await this.auditRepo.append({
      workspaceId: params.workspaceId,
      actorUserId: params.reviewerUserId,
      eventType: isOverride ? "ANALYSIS_OVERRIDDEN" : "ANALYSIS_REVIEWED",
      resourceType: "analysis",
      resourceId: String(params.analysisId),
      actionSummary: isOverride
        ? `Overrode Analysis #${params.analysisId} from ${outcome.previousVerdict} to ${params.verdict}`
        : `Recorded governance review (${params.stance}) on Analysis #${params.analysisId}`,
      metadata: {
        stance: params.stance,
        previousVerdict: outcome.previousVerdict,
        reviewedVerdict: params.verdict ?? null,
        reason: params.reason,
        actorRole: params.actorRole,
      },
    });

    return this.getAnalysis(params.analysisId, params.workspaceId);
  }
}
