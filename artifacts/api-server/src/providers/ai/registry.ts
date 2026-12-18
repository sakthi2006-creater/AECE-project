import type { AppConfig } from "../../config/env.js";
import { OllamaProvider, type FetchLike } from "./ollama.provider.js";
import type { AIProvider, AIProviderStatus } from "./types.js";

export class AIProviderRegistry {
  private readonly config: AppConfig["ai"];
  private readonly localProvider: AIProvider | null;

  constructor(config: AppConfig["ai"], fetchFn?: FetchLike) {
    this.config = config;
    this.localProvider =
      config.provider === "ollama"
        ? new OllamaProvider({
            baseUrl: config.ollamaBaseUrl,
            defaultModel: config.ollamaModel,
            timeoutMs: config.ollamaTimeoutMs,
            fetchFn,
          })
        : null;
  }

  getActiveProvider(): AIProvider | null {
    return this.localProvider;
  }

  async getStatus(): Promise<AIProviderStatus> {
    const checkedAt = new Date().toISOString();

    if (this.config.provider === "disabled") {
      return {
        provider: "disabled",
        locality: "none",
        available: false,
        state: "disabled",
        mode: "rule-based-fallback",
        installedModels: [],
        reason: "AI provider is explicitly disabled; rule-based mode active.",
        checkedAt,
      };
    }

    if (this.config.provider === "openai") {
      return {
        provider: "openai",
        locality: "cloud",
        available: this.config.cloudAiEnabled && this.config.openAiConfigured,
        state:
          this.config.cloudAiEnabled && this.config.openAiConfigured ? "available" : "disabled",
        mode:
          this.config.cloudAiEnabled && this.config.openAiConfigured
            ? "cloud-llm"
            : "rule-based-fallback",
        installedModels: [],
        reason:
          this.config.cloudAiEnabled && this.config.openAiConfigured
            ? "Cloud AI provider explicitly enabled and configured."
            : "Cloud AI provider is disabled or missing credentials; rule-based fallback active.",
        checkedAt,
      };
    }

    if (!this.localProvider) {
      return {
        provider: "ollama",
        locality: "local",
        available: false,
        state: "disabled",
        mode: "rule-based-fallback",
        installedModels: [],
        reason: "Local Ollama provider not initialized.",
        checkedAt,
      };
    }

    return this.localProvider.checkAvailability();
  }
}
