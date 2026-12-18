import { AppError } from "../middlewares/errorHandler.js";
import {
  DecisionsRepository,
  type DecisionRecord,
  type DecisionVerdict,
} from "../repositories/decisions.repository.js";
import { broadcast } from "../lib/websocket.js";

export class GovernanceService {
  constructor(private readonly decisionsRepo: DecisionsRepository) {}

  async overrideDecision(params: {
    decisionId: number;
    overrideDecision: DecisionVerdict;
    reason: string;
    workspaceId?: number;
  }): Promise<DecisionRecord> {
    const existing = await this.decisionsRepo.getById(params.decisionId);
    if (!existing) {
      throw new AppError(
        404,
        "DECISION_NOT_FOUND",
        `Decision #${params.decisionId} was not found.`,
      );
    }
    if (
      params.workspaceId !== undefined &&
      existing.workspaceId !== null &&
      existing.workspaceId !== params.workspaceId
    ) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        `Decision #${params.decisionId} belongs to a different workspace.`,
      );
    }

    const updated = await this.decisionsRepo.applyOverride(params);
    if (!updated) {
      throw new AppError(
        404,
        "DECISION_NOT_FOUND",
        `Decision #${params.decisionId} was not found.`,
      );
    }
    broadcast("decision_override", updated, params.workspaceId ?? updated.workspaceId);
    return updated;
  }
}
