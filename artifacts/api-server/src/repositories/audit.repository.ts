import { createHash } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { auditEventsTable, type AeceDatabase } from "@workspace/db";

export interface AppendAuditEventInput {
  workspaceId?: number | null;
  actorUserId?: number | null;
  eventType: string;
  resourceType: string;
  resourceId: string;
  actionSummary: string;
  metadata?: Record<string, unknown>;
}

function computeEventHash(payload: {
  prevHash: string;
  workspaceId: number | null;
  actorUserId: number | null;
  eventType: string;
  resourceType: string;
  resourceId: string;
  actionSummary: string;
  metadataJson: string;
  createdAtMs: number;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        payload.prevHash,
        payload.workspaceId,
        payload.actorUserId,
        payload.eventType,
        payload.resourceType,
        payload.resourceId,
        payload.actionSummary,
        payload.metadataJson,
        payload.createdAtMs,
      ]),
    )
    .digest("hex");
}

/**
 * Append-only audit repository with cryptographic hash chaining.
 * Deliberately omits update/delete operations; database triggers also enforce immutability.
 */
export class AuditRepository {
  constructor(private readonly db: AeceDatabase) {}

  async append(input: AppendAuditEventInput) {
    const metadataJson = JSON.stringify(input.metadata ?? {});
    const createdAt = new Date();
    const createdAtMs = Math.floor(createdAt.getTime() / 1000) * 1000;
    const normalizedCreatedAt = new Date(createdAtMs);
    const wsId = input.workspaceId ?? null;

    const saved = this.db.transaction((tx) => {
      const prevRows = tx
        .select({ eventHash: auditEventsTable.eventHash })
        .from(auditEventsTable)
        .where(
          wsId !== null
            ? eq(auditEventsTable.workspaceId, wsId)
            : isNull(auditEventsTable.workspaceId),
        )
        .orderBy(desc(auditEventsTable.id))
        .limit(1)
        .all();

      const prevHash = prevRows[0]?.eventHash ?? "GENESIS";
      const eventHash = computeEventHash({
        prevHash,
        workspaceId: wsId,
        actorUserId: input.actorUserId ?? null,
        eventType: input.eventType,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        actionSummary: input.actionSummary,
        metadataJson,
        createdAtMs,
      });

      const [row] = tx
        .insert(auditEventsTable)
        .values({
          workspaceId: wsId,
          actorUserId: input.actorUserId ?? null,
          eventType: input.eventType,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          actionSummary: input.actionSummary,
          metadataJson,
          prevHash,
          eventHash,
          createdAt: normalizedCreatedAt,
        })
        .returning()
        .all();

      return row;
    });

    return {
      id: saved.id,
      workspaceId: saved.workspaceId,
      actorUserId: saved.actorUserId,
      eventType: saved.eventType,
      resourceType: saved.resourceType,
      resourceId: saved.resourceId,
      actionSummary: saved.actionSummary,
      metadata: JSON.parse(saved.metadataJson) as Record<string, unknown>,
      prevHash: saved.prevHash ?? null,
      eventHash: saved.eventHash ?? null,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async listByWorkspace(
    workspaceId: number,
    options?: { limit?: number; offset?: number; resourceType?: string },
  ) {
    const limit = options?.limit ?? 100;
    const offset = options?.offset ?? 0;
    const condition = options?.resourceType
      ? and(
          eq(auditEventsTable.workspaceId, workspaceId),
          eq(auditEventsTable.resourceType, options.resourceType),
        )
      : eq(auditEventsTable.workspaceId, workspaceId);

    const rows = await this.db
      .select()
      .from(auditEventsTable)
      .where(condition)
      .orderBy(desc(auditEventsTable.createdAt), desc(auditEventsTable.id))
      .limit(limit)
      .offset(offset);

    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspaceId,
      actorUserId: row.actorUserId,
      eventType: row.eventType,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      actionSummary: row.actionSummary,
      metadata: JSON.parse(row.metadataJson) as Record<string, unknown>,
      prevHash: row.prevHash ?? null,
      eventHash: row.eventHash ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async verifyIntegrity(workspaceId: number): Promise<{
    valid: boolean;
    totalChecked: number;
    chainedCount: number;
    legacyUnchainedCount: number;
    brokenEventId: number | null;
    reason?: string;
  }> {
    const rows = await this.db
      .select()
      .from(auditEventsTable)
      .where(eq(auditEventsTable.workspaceId, workspaceId))
      .orderBy(asc(auditEventsTable.id));

    let expectedPrevHash = "GENESIS";
    let chainedCount = 0;
    let legacyUnchainedCount = 0;

    for (const row of rows) {
      if (!row.eventHash) {
        legacyUnchainedCount += 1;
        continue;
      }
      chainedCount += 1;
      if (row.prevHash !== expectedPrevHash) {
        return {
          valid: false,
          totalChecked: rows.length,
          chainedCount,
          legacyUnchainedCount,
          brokenEventId: row.id,
          reason: `Hash chain discontinuity at audit event #${row.id}.`,
        };
      }
      const createdAtMs = Math.floor(row.createdAt.getTime() / 1000) * 1000;
      const recomputed = computeEventHash({
        prevHash: row.prevHash,
        workspaceId: row.workspaceId ?? null,
        actorUserId: row.actorUserId ?? null,
        eventType: row.eventType,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        actionSummary: row.actionSummary,
        metadataJson: row.metadataJson,
        createdAtMs,
      });
      if (recomputed !== row.eventHash) {
        return {
          valid: false,
          totalChecked: rows.length,
          chainedCount,
          legacyUnchainedCount,
          brokenEventId: row.id,
          reason: `Digest mismatch at audit event #${row.id}.`,
        };
      }
      expectedPrevHash = row.eventHash;
    }

    return {
      valid: true,
      totalChecked: rows.length,
      chainedCount,
      legacyUnchainedCount,
      brokenEventId: null,
    };
  }
}
