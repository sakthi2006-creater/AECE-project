import type {
  AIGenerateRequest,
  AIGenerateResponse,
  AIProvider,
  AIProviderStatus,
} from "./types.js";

export type FetchLike = typeof fetch;

export interface OllamaProviderOptions {
  baseUrl: string;
  defaultModel: string;
  timeoutMs: number;
  fetchFn?: FetchLike;
}

interface OllamaTagsResponse {
  models?: Array<{ name?: string }>;
}

interface OllamaGenerateResponse {
  model?: string;
  response?: string;
}

export class OllamaUnavailableError extends Error {
  readonly state: AIProviderStatus["state"];

  constructor(state: AIProviderStatus["state"], message: string) {
    super(message);
    this.name = "OllamaUnavailableError";
    this.state = state;
  }
}

export class OllamaProvider implements AIProvider {
  readonly kind = "ollama" as const;
  readonly locality = "local" as const;
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(options: OllamaProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.defaultModel = options.defaultModel;
    this.timeoutMs = options.timeoutMs;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async checkAvailability(): Promise<AIProviderStatus> {
    const checkedAt = new Date().toISOString();
    try {
      const response = await this.fetchFn(`${this.baseUrl}/api/tags`, {
        method: "GET",
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        return {
          provider: "ollama",
          locality: "local",
          available: false,
          state: "server_unreachable",
          mode: "rule-based-fallback",
          endpoint: this.baseUrl,
          configuredModel: this.defaultModel,
          installedModels: [],
          reason: `Ollama responded with HTTP ${response.status}.`,
          checkedAt,
        };
      }

      const payload = (await response.json()) as OllamaTagsResponse;
      const installedModels = (payload.models ?? [])
        .map((m) => m.name)
        .filter((name): name is string => typeof name === "string" && name.length > 0);

      const hasConfiguredModel = installedModels.some(
        (m) => m === this.defaultModel || m.startsWith(`${this.defaultModel}:`),
      );

      if (!hasConfiguredModel) {
        return {
          provider: "ollama",
          locality: "local",
          available: false,
          state: "model_missing",
          mode: "rule-based-fallback",
          endpoint: this.baseUrl,
          configuredModel: this.defaultModel,
          installedModels,
          reason:
            installedModels.length === 0
              ? `Ollama server is running, but no models are installed (configured: ${this.defaultModel}).`
              : `Ollama server is running, but configured model "${this.defaultModel}" is not installed.`,
          checkedAt,
        };
      }

      return {
        provider: "ollama",
        locality: "local",
        available: true,
        state: "available",
        mode: "local-llm",
        endpoint: this.baseUrl,
        configuredModel: this.defaultModel,
        installedModels,
        reason: `Local Ollama server and model "${this.defaultModel}" are ready.`,
        checkedAt,
      };
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      return {
        provider: "ollama",
        locality: "local",
        available: false,
        state: isTimeout ? "timeout" : "server_unreachable",
        mode: "rule-based-fallback",
        endpoint: this.baseUrl,
        configuredModel: this.defaultModel,
        installedModels: [],
        reason: isTimeout
          ? `Ollama availability check timed out after ${this.timeoutMs}ms.`
          : "Local Ollama server is not reachable.",
        checkedAt,
      };
    }
  }

  async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const model = request.model ?? this.defaultModel;
    const started = Date.now();
    try {
      const response = await this.fetchFn(`${this.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(this.timeoutMs),
        body: JSON.stringify({
          model,
          prompt: request.prompt,
          system: request.systemPrompt,
          stream: false,
          options:
            request.temperature !== undefined ? { temperature: request.temperature } : undefined,
        }),
      });

      if (!response.ok) {
        throw new OllamaUnavailableError(
          response.status === 404 ? "model_missing" : "server_unreachable",
          `Ollama generate failed with HTTP ${response.status}.`,
        );
      }

      const payload = (await response.json()) as OllamaGenerateResponse;
      return {
        provider: "ollama",
        model: payload.model ?? model,
        content: payload.response ?? "",
        durationMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof OllamaUnavailableError) throw err;
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new OllamaUnavailableError(
        isTimeout ? "timeout" : "server_unreachable",
        isTimeout
          ? `Ollama request timed out after ${this.timeoutMs}ms.`
          : "Local Ollama server could not be reached.",
      );
    }
  }
}
