import { and, desc, eq } from "drizzle-orm";
import { riskItemsTable, type AeceDatabase } from "@workspace/db";

export type RiskStatus = "OPEN" | "IN_PROGRESS" | "MITIGATED";
export type RiskSeverity = "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "SEVERE_LOW_PROBABILITY";
export type NistFunction = "GOVERN" | "MAP" | "MEASURE" | "MANAGE";

export function classifyServerRiskSeverity(likelihood: number, impact: number): RiskSeverity {
  const l = Math.max(1, Math.min(5, Math.round(likelihood)));
  const i = Math.max(1, Math.min(5, Math.round(impact)));
  const score = l * i;
  if (i === 5 && l <= 2) return "SEVERE_LOW_PROBABILITY";
  if (score >= 16 || (i === 5 && l >= 3)) return "CRITICAL";
  if (score >= 10) return "HIGH";
  if (score >= 5) return "MODERATE";
  return "LOW";
}

export interface RiskItemDto {
  id: number;
  workspaceId: number;
  aiSystemId: number | null;
  title: string;
  description: string | null;
  category: string;
  nistFunction: NistFunction;
  likelihood: number;
  impact: number;
  inherentScore: number;
  residualLikelihood: number;
  residualImpact: number;
  residualScore: number;
  inherentSeverity: RiskSeverity;
  residualSeverity: RiskSeverity;
  ownerName: string;
  evidenceRefs: string[];
  mitigationPlan: string;
  status: RiskStatus;
  reviewDate: string;
  history: string[];
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

function safeParseArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapRiskRow(row: typeof riskItemsTable.$inferSelect): RiskItemDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    aiSystemId: row.aiSystemId,
    title: row.title,
    description: row.description,
    category: row.category,
    nistFunction: row.nistFunction as NistFunction,
    likelihood: row.likelihood,
    impact: row.impact,
    inherentScore: row.inherentScore,
    residualLikelihood: row.residualLikelihood,
    residualImpact: row.residualImpact,
    residualScore: row.residualScore,
    inherentSeverity: row.inherentSeverity as RiskSeverity,
    residualSeverity: row.residualSeverity as RiskSeverity,
    ownerName: row.ownerName,
    evidenceRefs: safeParseArray(row.evidenceRefsJson),
    mitigationPlan: row.mitigationPlan,
    status: row.status as RiskStatus,
    reviewDate: row.reviewDate,
    history: safeParseArray(row.historyJson),
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class RisksRepository {
  constructor(private readonly db: AeceDatabase) {}

  async listByWorkspace(workspaceId: number): Promise<RiskItemDto[]> {
    const rows = await this.db
      .select()
      .from(riskItemsTable)
      .where(eq(riskItemsTable.workspaceId, workspaceId))
      .orderBy(desc(riskItemsTable.updatedAt), desc(riskItemsTable.id));
    return rows.map(mapRiskRow);
  }

  async getByIdInWorkspace(id: number, workspaceId: number): Promise<RiskItemDto | null> {
    const rows = await this.db
      .select()
      .from(riskItemsTable)
      .where(and(eq(riskItemsTable.id, id), eq(riskItemsTable.workspaceId, workspaceId)))
      .limit(1);
    return rows[0] ? mapRiskRow(rows[0]) : null;
  }

  async create(params: {
    workspaceId: number;
    userId: number;
    actorLabel: string;
    aiSystemId?: number | null;
    title: string;
    description?: string | null;
    category: string;
    nistFunction?: NistFunction;
    likelihood: number;
    impact: number;
    residualLikelihood?: number;
    residualImpact?: number;
    ownerName: string;
    evidenceRefs?: string[];
    mitigationPlan: string;
    status?: RiskStatus;
    reviewDate?: string;
  }): Promise<RiskItemDto> {
    const inhScore = params.likelihood * params.impact;
    const resL = params.residualLikelihood ?? params.likelihood;
    const resI = params.residualImpact ?? params.impact;
    const resScore = resL * resI;
    const inhSev = classifyServerRiskSeverity(params.likelihood, params.impact);
    const resSev = classifyServerRiskSeverity(resL, resI);
    const today = params.reviewDate ?? new Date().toISOString().slice(0, 10);
    const now = new Date();
    const initialHistory = [
      `${now.toISOString()}: Created by ${params.actorLabel} (Inherent ${params.likelihood}×${params.impact}=${inhScore} [${inhSev}], Residual ${resL}×${resI}=${resScore} [${resSev}])`,
    ];

    const [created] = await this.db
      .insert(riskItemsTable)
      .values({
        workspaceId: params.workspaceId,
        aiSystemId: params.aiSystemId ?? null,
        title: params.title,
        description: params.description ?? null,
        category: params.category,
        nistFunction: params.nistFunction ?? "MAP",
        likelihood: params.likelihood,
        impact: params.impact,
        inherentScore: inhScore,
        residualLikelihood: resL,
        residualImpact: resI,
        residualScore: resScore,
        inherentSeverity: inhSev,
        residualSeverity: resSev,
        ownerName: params.ownerName,
        evidenceRefsJson: JSON.stringify(params.evidenceRefs ?? []),
        mitigationPlan: params.mitigationPlan,
        status: params.status ?? "OPEN",
        reviewDate: today,
        historyJson: JSON.stringify(initialHistory),
        createdByUserId: params.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return mapRiskRow(created);
  }

  async updateInWorkspace(params: {
    id: number;
    workspaceId: number;
    actorLabel: string;
    title?: string;
    description?: string | null;
    category?: string;
    nistFunction?: NistFunction;
    likelihood?: number;
    impact?: number;
    residualLikelihood?: number;
    residualImpact?: number;
    ownerName?: string;
    evidenceRefs?: string[];
    mitigationPlan?: string;
    status?: RiskStatus;
    reviewDate?: string;
  }): Promise<{ previous: RiskItemDto; updated: RiskItemDto } | null> {
    const existing = await this.getByIdInWorkspace(params.id, params.workspaceId);
    if (!existing) return null;

    const nextL = params.likelihood ?? existing.likelihood;
    const nextI = params.impact ?? existing.impact;
    const nextResL = params.residualLikelihood ?? existing.residualLikelihood;
    const nextResI = params.residualImpact ?? existing.residualImpact;
    const inhScore = nextL * nextI;
    const resScore = nextResL * nextResI;
    const inhSev = classifyServerRiskSeverity(nextL, nextI);
    const resSev = classifyServerRiskSeverity(nextResL, nextResI);
    const nextStatus = params.status ?? existing.status;
    const now = new Date();
    const today = params.reviewDate ?? now.toISOString().slice(0, 10);

    const changes: string[] = [];
    if (params.status && params.status !== existing.status) {
      changes.push(`status ${existing.status} → ${params.status}`);
    }
    if (params.likelihood !== undefined || params.impact !== undefined) {
      changes.push(`inherent ${nextL}×${nextI}=${inhScore} (${inhSev})`);
    }
    if (
      params.residualLikelihood !== undefined ||
      params.residualImpact !== undefined
    ) {
      changes.push(`residual ${nextResL}×${nextResI}=${resScore} (${resSev})`);
    }
    if (params.ownerName && params.ownerName !== existing.ownerName) {
      changes.push(`owner → ${params.ownerName}`);
    }
    if (params.mitigationPlan && params.mitigationPlan !== existing.mitigationPlan) {
      changes.push("mitigation updated");
    }
    if (params.title && params.title !== existing.title) {
      changes.push("title updated");
    }
    if (params.category && params.category !== existing.category) {
      changes.push(`category → ${params.category}`);
    }
    if (params.nistFunction && params.nistFunction !== existing.nistFunction) {
      changes.push(`NIST → ${params.nistFunction}`);
    }
    if (params.evidenceRefs !== undefined) {
      changes.push("evidence references updated");
    }
    if (params.description !== undefined && params.description !== existing.description) {
      changes.push("description updated");
    }

    const historyNote = `${now.toISOString()}: Updated by ${params.actorLabel} (${
      changes.length > 0 ? changes.join("; ") : "metadata reviewed"
    })`;

    const [saved] = await this.db
      .update(riskItemsTable)
      .set({
        title: params.title ?? existing.title,
        description: params.description !== undefined ? params.description : existing.description,
        category: params.category ?? existing.category,
        nistFunction: params.nistFunction ?? existing.nistFunction,
        likelihood: nextL,
        impact: nextI,
        inherentScore: inhScore,
        residualLikelihood: nextResL,
        residualImpact: nextResI,
        residualScore: resScore,
        inherentSeverity: inhSev,
        residualSeverity: resSev,
        ownerName: params.ownerName ?? existing.ownerName,
        evidenceRefsJson: JSON.stringify(params.evidenceRefs ?? existing.evidenceRefs),
        mitigationPlan: params.mitigationPlan ?? existing.mitigationPlan,
        status: nextStatus,
        reviewDate: today,
        historyJson: JSON.stringify([historyNote, ...existing.history]),
        updatedAt: now,
      })
      .where(and(eq(riskItemsTable.id, params.id), eq(riskItemsTable.workspaceId, params.workspaceId)))
      .returning();

    return saved ? { previous: existing, updated: mapRiskRow(saved) } : null;
  }

  async deleteInWorkspace(id: number, workspaceId: number): Promise<RiskItemDto | null> {
    const existing = await this.getByIdInWorkspace(id, workspaceId);
    if (!existing) return null;
    await this.db
      .delete(riskItemsTable)
      .where(and(eq(riskItemsTable.id, id), eq(riskItemsTable.workspaceId, workspaceId)));
    return existing;
  }
}
