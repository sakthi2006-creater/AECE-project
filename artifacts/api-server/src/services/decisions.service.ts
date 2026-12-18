import { AppError } from "../middlewares/errorHandler.js";
import {
  DecisionsRepository,
  type DecisionListResult,
  type DecisionRecord,
  type DecisionSummaryStats,
  type DecisionVerdict,
  type FeedbackRecord,
} from "../repositories/decisions.repository.js";

export class DecisionsService {
  constructor(private readonly decisionsRepo: DecisionsRepository) {}

  async listDecisions(params: {
    limit: number;
    offset: number;
    decision?: DecisionVerdict;
    workspaceId?: number;
  }): Promise<DecisionListResult> {
    return this.decisionsRepo.list(params);
  }

  async getDecisionById(id: number, workspaceId?: number): Promise<DecisionRecord> {
    const found = await this.decisionsRepo.getById(id);
    if (!found) {
      throw new AppError(404, "DECISION_NOT_FOUND", `Decision #${id} was not found.`);
    }
    if (
      workspaceId !== undefined &&
      found.workspaceId !== null &&
      found.workspaceId !== workspaceId
    ) {
      throw new AppError(
        403,
        "WORKSPACE_FORBIDDEN",
        `Decision #${id} belongs to a different workspace.`,
      );
    }
    return found;
  }

  async listFeedback(decisionId: number, workspaceId?: number): Promise<FeedbackRecord[]> {
    await this.getDecisionById(decisionId, workspaceId);
    return this.decisionsRepo.listFeedback(decisionId, workspaceId);
  }

  async submitFeedback(params: {
    decisionId: number;
    workspaceId?: number;
    actorUserId?: number;
    userFeedback: "approve" | "reject";
    comment?: string | null;
  }): Promise<FeedbackRecord> {
    await this.getDecisionById(params.decisionId, params.workspaceId);
    return this.decisionsRepo.addFeedback(params);
  }

  async getSummaryStats(workspaceId?: number): Promise<DecisionSummaryStats> {
    return this.decisionsRepo.getSummaryStats(workspaceId);
  }
}
