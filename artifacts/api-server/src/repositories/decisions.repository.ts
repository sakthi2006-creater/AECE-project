import { and, avg, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import {
  decisionsTable,
  feedbackTable,
  type AeceDatabase,
  type Decision,
} from "@workspace/db";

export type DecisionVerdict = "APPROVED" | "CONDITIONAL" | "FLAGGED" | "BLOCKED";

export interface FrameworkScoresRecord {
  utilitarian: number;
  deontological: number;
  virtue: number;
  care: number;
  context: number;
}

export interface DecisionRecord {
  id: number;
  workspaceId: number | null;
  scenario: string;
  ethicalScore: number;
  decision: DecisionVerdict;
  explanation: string;
  alternatives: string[];
  frameworkScores: FrameworkScoresRecord;
  timestamp: string;
  isOverridden: boolean;
  overrideDecision: DecisionVerdict | null;
  overrideReason: string | null;
}

export interface DecisionListResult {
  decisions: DecisionRecord[];
  total: number;
  offset: number;
  limit: number;
}

export interface DecisionSummaryStats {
  totalDecisions: number;
  approvedCount: number;
  conditionalCount: number;
  flaggedCount: number;
  blockedCount: number;
  averageScore: number;
}

export interface CreateDecisionInput {
  workspaceId?: number | null;
  scenario: string;
  ethicalScore: number;
  decision: DecisionVerdict;
  explanation: string;
  alternatives: string[];
  frameworkScores: FrameworkScoresRecord;
}

export interface CreateFeedbackInput {
  decisionId: number;
  workspaceId?: number | null;
  actorUserId?: number | null;
  userFeedback: "approve" | "reject";
  comment?: string | null;
}

export interface FeedbackRecord {
  id: number;
  decisionId: number;
  workspaceId: number | null;
  actorUserId: number | null;
  userFeedback: "approve" | "reject";
  comment: string | null;
  timestamp: string;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_SCORES: FrameworkScoresRecord = {
  utilitarian: 0,
  deontological: 0,
  virtue: 0,
  care: 0,
  context: 0,
};

export function mapDecisionRow(row: Decision): DecisionRecord {
  const alternatives = safeParseJson<string[]>(row.alternatives, []);
  const frameworkScores = safeParseJson<FrameworkScoresRecord>(
    row.frameworkScores,
    DEFAULT_SCORES,
  );
  return {
    id: row.id,
    workspaceId: row.workspaceId ?? null,
    scenario: row.scenario,
    ethicalScore: row.ethicalScore,
    decision: row.decision as DecisionVerdict,
    explanation: row.explanation,
    alternatives: Array.isArray(alternatives) ? alternatives : [],
    frameworkScores,
    timestamp:
      row.timestamp instanceof Date
        ? row.timestamp.toISOString()
        : new Date(row.timestamp).toISOString(),
    isOverridden: Boolean(row.isOverridden),
    overrideDecision: (row.overrideDecision as DecisionVerdict | null) ?? null,
    overrideReason: row.overrideReason ?? null,
  };
}

export class DecisionsRepository {
  constructor(private readonly db: AeceDatabase) {}

  async list(params: {
    limit: number;
    offset: number;
    decision?: DecisionVerdict;
    workspaceId?: number;
  }): Promise<DecisionListResult> {
    const decisionClause = params.decision
      ? eq(decisionsTable.decision, params.decision)
      : undefined;
    const workspaceClause =
      params.workspaceId !== undefined
        ? or(eq(decisionsTable.workspaceId, params.workspaceId), isNull(decisionsTable.workspaceId))
        : undefined;
    const whereClause =
      decisionClause && workspaceClause
        ? and(decisionClause, workspaceClause)
        : decisionClause ?? workspaceClause;

    const [rows, countRows] = await Promise.all([
      whereClause
        ? this.db
            .select()
            .from(decisionsTable)
            .where(whereClause)
            .orderBy(desc(decisionsTable.timestamp), desc(decisionsTable.id))
            .limit(params.limit)
            .offset(params.offset)
        : this.db
            .select()
            .from(decisionsTable)
            .orderBy(desc(decisionsTable.timestamp), desc(decisionsTable.id))
            .limit(params.limit)
            .offset(params.offset),
      whereClause
        ? this.db.select({ count: count() }).from(decisionsTable).where(whereClause)
        : this.db.select({ count: count() }).from(decisionsTable),
    ]);

    return {
      decisions: rows.map(mapDecisionRow),
      total: Number(countRows[0]?.count ?? 0),
      offset: params.offset,
      limit: params.limit,
    };
  }

  async getById(id: number): Promise<DecisionRecord | null> {
    const rows = await this.db
      .select()
      .from(decisionsTable)
      .where(eq(decisionsTable.id, id))
      .limit(1);
    return rows[0] ? mapDecisionRow(rows[0]) : null;
  }

  async create(input: CreateDecisionInput): Promise<DecisionRecord> {
    const [saved] = await this.db
      .insert(decisionsTable)
      .values({
        workspaceId: input.workspaceId ?? null,
        scenario: input.scenario,
        ethicalScore: input.ethicalScore,
        decision: input.decision,
        explanation: input.explanation,
        alternatives: JSON.stringify(input.alternatives),
        frameworkScores: JSON.stringify(input.frameworkScores),
        isOverridden: false,
      })
      .returning();
    return mapDecisionRow(saved);
  }

  async applyOverride(params: {
    decisionId: number;
    overrideDecision: DecisionVerdict;
    reason: string;
  }): Promise<DecisionRecord | null> {
    const [updated] = await this.db
      .update(decisionsTable)
      .set({
        isOverridden: true,
        overrideDecision: params.overrideDecision,
        overrideReason: params.reason,
      })
      .where(eq(decisionsTable.id, params.decisionId))
      .returning();
    return updated ? mapDecisionRow(updated) : null;
  }

  async addFeedback(input: CreateFeedbackInput): Promise<FeedbackRecord> {
    const [saved] = await this.db
      .insert(feedbackTable)
      .values({
        decisionId: input.decisionId,
        workspaceId: input.workspaceId ?? null,
        actorUserId: input.actorUserId ?? null,
        userFeedback: input.userFeedback,
        comment: input.comment ?? null,
      })
      .returning();

    return {
      id: saved.id,
      decisionId: saved.decisionId,
      workspaceId: saved.workspaceId ?? null,
      actorUserId: saved.actorUserId ?? null,
      userFeedback: saved.userFeedback as "approve" | "reject",
      comment: saved.comment ?? null,
      timestamp:
        saved.timestamp instanceof Date
          ? saved.timestamp.toISOString()
          : new Date(saved.timestamp).toISOString(),
    };
  }

  async listFeedback(decisionId: number, workspaceId?: number): Promise<FeedbackRecord[]> {
    const wsClause =
      workspaceId !== undefined
        ? or(eq(feedbackTable.workspaceId, workspaceId), isNull(feedbackTable.workspaceId))
        : undefined;
    const whereClause = wsClause
      ? and(eq(feedbackTable.decisionId, decisionId), wsClause)
      : eq(feedbackTable.decisionId, decisionId);

    const rows = await this.db
      .select()
      .from(feedbackTable)
      .where(whereClause)
      .orderBy(desc(feedbackTable.timestamp), desc(feedbackTable.id));

    return rows.map((row) => ({
      id: row.id,
      decisionId: row.decisionId,
      workspaceId: row.workspaceId ?? null,
      actorUserId: row.actorUserId ?? null,
      userFeedback: row.userFeedback as "approve" | "reject",
      comment: row.comment ?? null,
      timestamp:
        row.timestamp instanceof Date
          ? row.timestamp.toISOString()
          : new Date(row.timestamp).toISOString(),
    }));
  }

  async getSummaryStats(workspaceId?: number): Promise<DecisionSummaryStats> {
    const wsClause =
      workspaceId !== undefined
        ? or(eq(decisionsTable.workspaceId, workspaceId), isNull(decisionsTable.workspaceId))
        : undefined;
    const query = this.db
      .select({
        total: count(),
        approved: sql<number>`sum(case when decision = 'APPROVED' then 1 else 0 end)`,
        conditional: sql<number>`sum(case when decision = 'CONDITIONAL' then 1 else 0 end)`,
        flagged: sql<number>`sum(case when decision = 'FLAGGED' then 1 else 0 end)`,
        blocked: sql<number>`sum(case when decision = 'BLOCKED' then 1 else 0 end)`,
        avgScore: avg(decisionsTable.ethicalScore),
      })
      .from(decisionsTable);
    const stats = wsClause ? await query.where(wsClause) : await query;

    const row = stats[0];
    return {
      totalDecisions: Number(row?.total ?? 0),
      approvedCount: Number(row?.approved ?? 0),
      conditionalCount: Number(row?.conditional ?? 0),
      flaggedCount: Number(row?.flagged ?? 0),
      blockedCount: Number(row?.blocked ?? 0),
      averageScore: Number(row?.avgScore ?? 0),
    };
  }
}
