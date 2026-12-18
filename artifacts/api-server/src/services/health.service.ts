import path from "node:path";
import { checkDatabaseHealth, type DatabaseConnection, type DatabaseHealth } from "@workspace/db";
import type { AIProviderRegistry } from "../providers/ai/registry.js";
import type { AIProviderStatus } from "../providers/ai/types.js";
import { getUptime } from "../lib/websocket.js";

export interface LivenessReport {
  status: "alive";
  service: "aece-api";
  version: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessReport {
  ready: boolean;
  status: "ready" | "degraded" | "unavailable";
  database: DatabaseHealth;
  aiProvider: AIProviderStatus;
  timestamp: string;
}

export class HealthService {
  constructor(
    private readonly dbConn: Pick<DatabaseConnection, "sqlite" | "dbPath">,
    private readonly aiRegistry: AIProviderRegistry,
  ) {}

  getLiveness(): LivenessReport {
    return {
      status: "alive",
      service: "aece-api",
      version: "2.0.0-phase2.1",
      uptimeSeconds: getUptime(),
      timestamp: new Date().toISOString(),
    };
  }

  getDatabaseHealth(): DatabaseHealth {
    const raw = checkDatabaseHealth(this.dbConn);
    return {
      ...raw,
      dbPath: raw.dbPath === ":memory:" ? ":memory:" : path.basename(raw.dbPath),
    };
  }

  async getAIProviderStatus(): Promise<AIProviderStatus> {
    return this.aiRegistry.getStatus();
  }

  async getReadiness(): Promise<ReadinessReport> {
    const database = this.getDatabaseHealth();
    const aiProvider = await this.getAIProviderStatus();

    const ready = database.connected && database.integrityOk;
    const status: ReadinessReport["status"] = !ready
      ? "unavailable"
      : aiProvider.available
        ? "ready"
        : "degraded";

    return {
      ready,
      status,
      database,
      aiProvider,
      timestamp: new Date().toISOString(),
    };
  }
}
