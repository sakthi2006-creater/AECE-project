import { Router, type IRouter } from "express";
import { z } from "@workspace/api-zod";
import {
  evaluateWithOpenAI,
  computeFallbackScores,
  computeEthicalScore,
  scoreToDecision,
  generateFallbackExplanation,
  generateFallbackAlternatives,
} from "../lib/ethical-engine.js";
import { broadcast } from "../lib/websocket.js";
import { validateRequest } from "../middlewares/validate.js";
import { createAuthMiddleware, createWorkspaceGuard } from "../middlewares/auth.js";
import type { AppConfig } from "../config/env.js";
import type { AuthService } from "../services/auth.service.js";
import type { WorkspacesRepository } from "../repositories/workspaces.repository.js";
import type { AuditRepository } from "../repositories/audit.repository.js";
import type { DecisionsRepository } from "../repositories/decisions.repository.js";
import type { WeightsRepository } from "../repositories/weights.repository.js";

const evaluateBodySchema = z.object({
  scenario: z.string().trim().min(1, "scenario is required").max(10000),
  context: z.string().trim().max(5000).optional(),
});

export function createLegacyEvaluateRouter(
  decisionsRepo: DecisionsRepository,
  weightsRepo: WeightsRepository,
  config: AppConfig,
  authService: AuthService,
  workspacesRepo: WorkspacesRepository,
  auditRepo: AuditRepository,
): IRouter {
  const router: IRouter = Router();

  router.post(
    "/evaluate-action",
    createAuthMiddleware(authService),
    createWorkspaceGuard(workspacesRepo, ["owner", "administrator", "analyst"]),
    validateRequest({ body: evaluateBodySchema }),
    async (req, res, next) => {
      try {
        const { scenario, context } = req.body as z.infer<typeof evaluateBodySchema>;
        const fullScenario = context ? `${scenario}\n\nContext: ${context}` : scenario;
        const weights = await weightsRepo.getLatest(req.resolvedWorkspaceId!);

        // Local-first invariant: never call cloud OpenAI unless AI_PROVIDER=openai & CLOUD_AI_ENABLED=true
        let result =
          config.ai.provider === "openai" &&
          config.ai.cloudAiEnabled &&
          config.ai.openAiConfigured
            ? await evaluateWithOpenAI(fullScenario, weights)
            : null;

        if (!result) {
          const frameworkScores = computeFallbackScores(fullScenario);
          const ethicalScore = computeEthicalScore(frameworkScores, weights);
          const decision = scoreToDecision(ethicalScore);
          result = {
            ethicalScore,
            decision,
            explanation: generateFallbackExplanation(fullScenario, frameworkScores, decision),
            alternatives: generateFallbackAlternatives(fullScenario, decision),
            frameworkScores,
          };
        }

        const saved = await decisionsRepo.create({
          workspaceId: req.resolvedWorkspaceId!,
          scenario,
          ethicalScore: result.ethicalScore,
          decision: result.decision,
          explanation: result.explanation,
          alternatives: result.alternatives,
          frameworkScores: result.frameworkScores,
        });

        await auditRepo.append({
          workspaceId: req.resolvedWorkspaceId!,
          actorUserId: req.auth!.user.id,
          eventType: "DECISION_EVALUATED",
          resourceType: "decision",
          resourceId: String(saved.id),
          actionSummary: `Evaluated legacy scenario #${saved.id} (${saved.decision}, score ${saved.ethicalScore})`,
        });

        broadcast("new_decision", saved, req.resolvedWorkspaceId!);
        res.json(saved);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
