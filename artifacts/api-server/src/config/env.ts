import { z } from "@workspace/api-zod";
import { isValidPostgresUrl } from "@workspace/db";

const booleanStringSchema = z
  .enum(["true", "false", "1", "0"])
  .default("false")
  .transform((v) => v === "true" || v === "1");

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.string().optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().optional(),
  RENDER_EXTERNAL_URL: z.string().optional(),
  REQUEST_BODY_LIMIT: z.string().min(2).default("1mb"),
  DATABASE_URL: z.string().optional(),
  PGLITE_DATA_DIR: z.string().optional(),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(20).default(5),
  AI_PROVIDER: z.enum(["ollama", "disabled", "openai"]).default("ollama"),
  OLLAMA_BASE_URL: z.string().url().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().min(1).default("llama3.2"),
  OLLAMA_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  CLOUD_AI_ENABLED: booleanStringSchema,
  AI_INTEGRATIONS_OPENAI_BASE_URL: z.string().optional(),
  AI_INTEGRATIONS_OPENAI_API_KEY: z.string().optional(),
});

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  isProduction: boolean;
  port: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  corsOrigins: string[];
  requestBodyLimit: string;
  database: {
    databaseUrl?: string;
    pgliteDataDir?: string;
    pgPoolMax: number;
  };
  ai: {
    provider: "ollama" | "disabled" | "openai";
    ollamaBaseUrl: string;
    ollamaModel: string;
    ollamaTimeoutMs: number;
    cloudAiEnabled: boolean;
    openAiConfigured: boolean;
  };
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = rawEnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new ConfigurationError(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const isProduction = data.NODE_ENV === "production";

  const rawPort = data.PORT ?? (isProduction ? undefined : "3001");
  if (!rawPort) {
    throw new ConfigurationError("PORT environment variable is required in production.");
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT value: "${rawPort}". Expected integer 1-65535.`);
  }

  const renderExternalUrl = data.RENDER_EXTERNAL_URL?.trim();
  const rawCors =
    data.CORS_ORIGIN ??
    (renderExternalUrl && renderExternalUrl.length > 0
      ? renderExternalUrl
      : isProduction
        ? undefined
        : "http://localhost:5173,http://127.0.0.1:5173");
  if (!rawCors) {
    throw new ConfigurationError("CORS_ORIGIN environment variable is required in production.");
  }
  const corsOrigins = rawCors
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);

  if (corsOrigins.length === 0) {
    throw new ConfigurationError("CORS_ORIGIN must include at least one allowed origin.");
  }
  if (isProduction && corsOrigins.includes("*")) {
    throw new ConfigurationError('CORS_ORIGIN cannot be "*" in production.');
  }
  for (const origin of corsOrigins) {
    if (origin === "*") continue;
    try {
      new URL(origin);
    } catch {
      throw new ConfigurationError(`Invalid CORS_ORIGIN entry: "${origin}".`);
    }
  }

  const databaseUrl = data.DATABASE_URL?.trim() || undefined;
  if (isProduction) {
    if (!databaseUrl || !isValidPostgresUrl(databaseUrl)) {
      throw new ConfigurationError(
        "DATABASE_URL must be a valid PostgreSQL connection string (postgres:// or postgresql://) in production.",
      );
    }
  } else if (databaseUrl && !isValidPostgresUrl(databaseUrl)) {
    throw new ConfigurationError(
      "DATABASE_URL must be a valid PostgreSQL connection string (postgres:// or postgresql://).",
    );
  }

  if (data.AI_PROVIDER === "openai" && !data.CLOUD_AI_ENABLED) {
    throw new ConfigurationError("CLOUD_AI_ENABLED=true is required when AI_PROVIDER=openai.");
  }

  const openAiConfigured = Boolean(
    data.CLOUD_AI_ENABLED &&
      data.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim() &&
      data.AI_INTEGRATIONS_OPENAI_API_KEY?.trim(),
  );

  return {
    nodeEnv: data.NODE_ENV,
    isProduction,
    port,
    logLevel: data.LOG_LEVEL,
    corsOrigins,
    requestBodyLimit: data.REQUEST_BODY_LIMIT,
    database: {
      databaseUrl,
      pgliteDataDir: data.PGLITE_DATA_DIR?.trim() || undefined,
      pgPoolMax: data.PG_POOL_MAX,
    },
    ai: {
      provider: data.AI_PROVIDER,
      ollamaBaseUrl: data.OLLAMA_BASE_URL.replace(/\/+$/, ""),
      ollamaModel: data.OLLAMA_MODEL,
      ollamaTimeoutMs: data.OLLAMA_TIMEOUT_MS,
      cloudAiEnabled: data.CLOUD_AI_ENABLED,
      openAiConfigured,
    },
  };
}
